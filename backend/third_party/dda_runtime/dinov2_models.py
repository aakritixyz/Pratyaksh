import torch
import torch.nn as nn
import torch.hub

CHANNELS = {
    "dinov2_vits14": 384,
    "dinov2_vitb14": 768,
    "dinov2_vitl14": 1024,
    "dinov2_vitg14": 1536,
}

class DINOv2Model(nn.Module):
    def __init__(self, name, num_classes=1):
        super(DINOv2Model, self).__init__()
        print(f"Loading local DINOv2 architecture: {name}")
        from dinov2.hub.backbones import dinov2_vitl14
        if name != 'dinov2_vitl14':
            raise ValueError('Only the pinned ViT-L/14 architecture is supported')
        self.model = dinov2_vitl14(pretrained=False)
        self.fc = nn.Linear(CHANNELS[name], num_classes)

    def forward(self, x, return_feature=False, return_tokens=False):
        if hasattr(self.model, 'forward_features'):
            features_dict = self.model.forward_features(x)
            features = features_dict['x_norm_clstoken']
        else:
            features = self.model(x)
            if isinstance(features, dict):
                features = features.get('x_norm_clstoken', features.get('last_hidden_state', None)[:, 0])

        if return_feature:
            return features, self.fc(features)

        return self.fc(features)
