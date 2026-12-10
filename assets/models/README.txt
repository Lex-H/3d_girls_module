此目錄存放 .glb 模型檔案。

Phase 1 需要至少一個角色模型：character_01.glb

免費取得 .glb 模型的方式：
  1. Sketchfab (sketchfab.com) → 下載 glTF 格式
  2. ReadyPlayerMe (readyplayer.me) → 匯出 .glb
  3. 若模型不存在，程式會自動顯示紫色佔位方塊，場景仍可正常操作

注意：
  - .glb 檔案已加入 .gitignore（防止大型二進位檔進版控）
  - 若需壓縮模型，使用 gltf-pipeline：
    npx gltf-pipeline -i input.glb -o output.glb --draco.compressionLevel 7
