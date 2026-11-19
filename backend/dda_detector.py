"""Offline DDA image adapters with pinned backbone and optional OpenFake classifier."""
from pathlib import Path
from threading import Lock
import sys
from detector import _sha256

ROOT = Path(__file__).parent
CHECKPOINT = ROOT / 'models/dda/DDA.pth'
MODEL_ID = 'Dual Data Alignment · DINOv2 ViT-L/14 + LoRA'
SHA256 = 'b27a31d39374803ddeff02bfabb2be76e190b04300490cddfafb24f683f37e3e'
CUTOFF = 0.5376907587051392
PREPROCESSING = 'dda-center-crop-336-clip-normalize-v1'
ADAPTED_CHECKPOINT = ROOT / 'checkpoints/dda-openfake-head.pt'
ADAPTED_SHA256 = 'b783b7c60f2507bd83086adf95adf11d004c0c73fa8bde4407168b29dbe62580'
ADAPTED_CUTOFF = 0.23291051387786865
ADAPTED_MODEL_ID = 'Pratyaksh · DDA OpenFake classifier'


def load_adapted_head(path=ADAPTED_CHECKPOINT):
    import torch
    if _sha256(path) != ADAPTED_SHA256:
        raise ValueError('OpenFake classifier checksum mismatch')
    state = torch.load(path, weights_only=True, map_location='cpu')
    if (state['backbone_sha256'] != SHA256 or state['preprocessing'] != PREPROCESSING
            or state['cutoff'] != ADAPTED_CUTOFF):
        raise ValueError('OpenFake classifier settings do not match the pinned backbone')
    for key,shape in [('weight',(1,1024)),('bias',(1,)),('feature_mean',(1024,)),('feature_std',(1024,))]:
        if tuple(state[key].shape)!=shape or not torch.isfinite(state[key]).all():
            raise ValueError('Invalid OpenFake classifier tensor: '+key)
    if not (state['feature_std']>0).all():raise ValueError('Invalid feature normalization')
    return state


def apply_adapted_head(features, head):
    import torch
    normalized=(features.float()-head['feature_mean'])/head['feature_std']
    return torch.nn.functional.linear(normalized,head['weight'],head['bias']).flatten()


class DDADetector:
    def __init__(self, *, use_adapted=False):
        self.lock = Lock()
        self.model = None
        self.device = None
        self.use_adapted = use_adapted
        self.adapted_head = None

    def _load(self):
        import torch
        if _sha256(CHECKPOINT) != SHA256:
            raise ValueError('DDA checkpoint checksum mismatch')
        state_head = load_adapted_head() if self.use_adapted else None
        source = str(ROOT / 'third_party')
        if source not in sys.path:sys.path.append(source)
        from dda_runtime.dinov2_models_lora import DINOv2ModelWithLoRA
        model = DINOv2ModelWithLoRA(name='dinov2_vitl14', lora_rank=8, lora_alpha=1)
        state = torch.load(CHECKPOINT, weights_only=True, map_location='cpu', mmap=True)
        model.load_state_dict(state['model'], strict=True)
        self.device = 'mps' if torch.backends.mps.is_available() else 'cpu'
        if self.use_adapted:
            from dda_runtime.lora import LoRALinear
            with torch.no_grad():
                for parent in list(model.modules()):
                    for name,child in list(parent.named_children()):
                        if isinstance(child,LoRALinear):
                            child.original_layer.weight.add_(child.lora.lora_B@child.lora.lora_A,alpha=child.lora.alpha/child.lora.rank)
                            setattr(parent,name,child.original_layer)
            self.adapted_head={key:value.to(self.device) if isinstance(value,torch.Tensor) else value for key,value in state_head.items()}
        self.model = model.eval().to(self.device)
        if self.use_adapted and self.device=='mps':
            self.model.half()
            torch.mps.empty_cache()

    @staticmethod
    def preprocess(image):
        from torchvision.transforms import CenterCrop, Compose, Normalize, ToTensor
        return Compose([CenterCrop(336), ToTensor(), Normalize(
            (.48145466, .4578275, .40821073), (.26862954, .26130258, .27577711))])(image)

    def adapted_logits(self, features):
        return apply_adapted_head(features,self.adapted_head)

    def _logit(self, tensor):
        if self.use_adapted:
            features, _ = self.model(tensor, return_feature=True)
            return self.adapted_logits(features)[0]
        return self.model(tensor).flatten()[0]

    def predict(self, image, *, explain=False):
        import torch
        with self.lock:
            if self.model is None:self._load()
            tensor = self.preprocess(image).unsqueeze(0).to(self.device)
            if self.use_adapted and self.device=='mps':tensor=tensor.half()
            with torch.inference_mode():
                logit = self._logit(tensor)
                score = logit.float().sigmoid().item()
                extra = {}
                if explain:
                    # Replace each quarter of the actual model input with its channel means.
                    means = tensor.mean(dim=(-2, -1), keepdim=True)
                    regions = []
                    try:
                        for name, row, col in [('upper left', 0, 0), ('upper right', 0, 1),
                                               ('lower left', 1, 0), ('lower right', 1, 1)]:
                            masked = tensor.clone()
                            masked[:, :, row*168:(row+1)*168, col*168:(col+1)*168] = means
                            masked_score = self._logit(masked).float().sigmoid().item()
                            if not 0 <= masked_score <= 1:
                                raise ValueError('Invalid masked score')
                            regions.append({'region': name, 'masked_score': masked_score,
                                            'change': masked_score - score})
                        extra['sensitivity'] = {'kind': 'crop_occlusion_v1', 'regions': regions}
                    except (RuntimeError, ValueError):
                        extra['sensitivity'] = {'kind': 'crop_occlusion_unavailable'}
            return {**extra,'deepfake_score':score,'raw_logit':logit.item(),'device':self.device,
                'weights_sha256':ADAPTED_SHA256 if self.use_adapted else SHA256,
                'backbone_sha256':SHA256,'model_id':ADAPTED_MODEL_ID if self.use_adapted else MODEL_ID,
                'preprocessing_version':PREPROCESSING,
                'feature_precision':'float16' if self.use_adapted and self.device=='mps' else 'float32'}
