# Photo scan demo

Open **Media Analysis → Photo**, add a sample and click **Run scan**. Start with the two Human samples, then try the other subjects. Labels come from the dataset. The generated examples are for the whole-image AI-generation check.

Source: https://huggingface.co/datasets/Yunncheng/Mirage-Test (revision 820a191bb0844ae74a1bd9eb57b28268257a4053). These examples were selected from correctly classified samples for a walkthrough. Use the full evaluation to measure accuracy.

| File | Dataset label | Recorded classifier score | Source file |
| --- | --- | ---: | --- |
| real-human.jpg | Real | 0.005 | `Human/0_real/7b7e568248714d42c511e02e9f7a465feec38f6f10fa58f45a690deaed85b9d7.jpg` |
| ai-generated-human.jpg | AI-generated | 0.832 | `Human/1_fake/Digicam/img_4608.jpg` |
| real-animal.jpg | Real | 0.018 | `Animal/0_real/a309425ca43e26916c4b213a57fa0f33f379a047348128e1378e82169be9254d.jpg` |
| ai-generated-animal.jpg | AI-generated | 0.976 | `Animal/1_fake/Digicam/img_4162.jpg` |
| real-object.jpg | Real | 0.000 | `Object/0_real/40aa117b7ac592ffb3a5a6e8d7d9769de7cd5cee0649d5fc73b69e7b529091af.jpg` |
| ai-generated-object.jpg | AI-generated | 0.998 | `Object/1_fake/amateurphoto-v6-forcu/img_2138.jpg` |
| real-scene.jpg | Real | 0.000 | `Scene/0_real/2ee57a093194aa6889b22c29e49a4d943570ee83f81a90317dba4a4ee58c012a.jpg` |
| ai-generated-scene.jpg | AI-generated | 0.500 | `Scene/1_fake/Flux_xhs_v2/img_467.jpg` |
