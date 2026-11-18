# Bundled inference code

DDA runtime: https://github.com/roy-ch/Dual-Data-Alignment, revision 08d6b414a33826403b9096cfdb7758d5eae12dbb. Only the model and LoRA inference modules are included. The DINOv2 constructor is modified to build the local architecture with pretrained=False instead of calling torch.hub. Licence retained in LICENSE.

DINOv2: https://github.com/facebookresearch/dinov2, revision 7764ea0f912e53c92e82eb78a2a1631e92725fc8. Inference modules from hub, models and layers are included; training/evaluation/data utilities are omitted. Licence retained in ../dinov2/LICENSE.

Checkpoints are not part of these source directories. setup_dda_model.py installs the pinned backbone separately. The Pratyaksh classification head is trained from local OpenFake data and is distributed separately in backend/checkpoints.
