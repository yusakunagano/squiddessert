# ゲーム用3Dモデル（Blender）

`build_models.py` がBlenderで飛行機・敵機・ビル4種・山・岩・橋を組み立て、`../models.glb` に書き出します。

```
blender -b -P build_models.py -- ../models.glb
# または pip install bpy して
python build_models.py ../models.glb
```
