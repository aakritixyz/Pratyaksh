import sys,unittest
from pathlib import Path
from unittest.mock import patch
import torch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import dda_detector as d

class AdaptedDDATests(unittest.TestCase):
    def test_bundled_dinov2_runtime_contains_model_constructor(self):
        root=Path(d.__file__).parent/'third_party'/'dinov2'/'models'
        self.assertTrue((root/'__init__.py').is_file())
        self.assertTrue((root/'vision_transformer.py').is_file())

    def test_bundled_head_has_expected_backbone_and_cutoff(self):
        head=d.load_adapted_head()
        self.assertEqual(head['backbone_sha256'],d.SHA256)
        self.assertEqual(head['cutoff'],d.ADAPTED_CUTOFF)

    def test_checksum_mismatch_is_rejected(self):
        with patch.object(d,'_sha256',return_value='bad'):
            with self.assertRaisesRegex(ValueError,'checksum'):d.load_adapted_head()

    def test_zero_normalization_scale_is_rejected(self):
        state=d.load_adapted_head();state['feature_std'][0]=0
        with patch.object(d,'_sha256',return_value=d.ADAPTED_SHA256),patch.object(torch,'load',return_value=state):
            with self.assertRaisesRegex(ValueError,'normalization'):d.load_adapted_head()

    def test_incompatible_preprocessing_is_rejected(self):
        state=d.load_adapted_head();state['preprocessing']='wrong'
        with patch.object(d,'_sha256',return_value=d.ADAPTED_SHA256),patch.object(torch,'load',return_value=state):
            with self.assertRaisesRegex(ValueError,'settings'):d.load_adapted_head()

    def test_normalized_features_use_learned_weight_and_bias(self):
        head={'feature_mean':torch.tensor([2.,4.]),'feature_std':torch.tensor([2.,2.]),
              'weight':torch.tensor([[3.,-2.]]),'bias':torch.tensor([.5])}
        logits=d.apply_adapted_head(torch.tensor([[4.,8.],[2.,4.]]),head)
        torch.testing.assert_close(logits,torch.tensor([-.5,.5]))

if __name__=='__main__':unittest.main()
