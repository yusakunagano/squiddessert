# テニスゲームの共同開発

このフォルダを含むリポジトリのルートで `python3 -m http.server 8000` を実行し、`http://localhost:8000/tennis-game/index.html` を開く。ビルドは不要。Three.js の読み込みにはネット接続を使う。

## 担当の目安

| 担当 | ファイル | 内容 |
| --- | --- | --- |
| Claude | game/settings.js | 初期設定、難易度、選手ID・能力値、コート特性 |
| Claude | game/match.js、rules.js、simulation.js | 試合開始、得点・ショット判定、ボール・選手の移動とCPU。`readBrace`＝端での踏ん張り（braceT/K/Dir） |
| Claude | game/ball.js | ボールの回転・曲がり・バウンド・転がり、打点の予測 |
| Claude | game/career.js、ranking.js、online.js | キャリア、トーナメント、ランキング、対戦通信 |
| Claude | game/ui.js、ui.css、input.js、audio.js | メニュー、HUD、タッチ操作、音 |
| ChatGPT | graphics/appearance.js、player.js | 選手ごとの画像・髪型・色、体型・手足とモデル読み込み |
| 共有 | graphics/body.js、models/human.js、tools/human/ | 選手の体と服（骨格・筋肉の動き・肌）とその作り方 |
| ChatGPT | graphics/motion.js、viewer.js、editor.js | 動作、確認用カメラ、ポーズ編集 |
| ChatGPT | graphics/court.js、stadium.js、lighting.js、camera.js、render.js | コート、会場、照明、試合カメラ、描画 |
| 共有 | graphics/broadcast.js | LED看板、試合時計、ナイター照明、得点時の看板演出 |
| 共有 | graphics/crowd.js、models/crowd.js | 観客（顔がボールを追う・拍手・立ち上がり）とその絵 |
| 共有 | graphics/staff.js、models/staff.js | 主審・線審・ボールパーソン |
| 共有 | graphics/effects.js | バウンドの跡・土ぼこり・球の残像、汗、カメラの揺れ。`hitEffects`＝打球の衝撃、`braceEffects`＝踏ん張る足元 |
| ChatGPT | models/、img/ | 3Dデータと画像 |
| 共有 | index.html、main.js、graphics/api.js | HTMLと読み込み順、メインループとリプレイ、描画の呼び出し口 |

## 変更を合わせる方法

- 同じ最新コミットから担当ごとにブランチを作り、統合先にそれぞれPRを出す。片方を取り込んだらもう片方に統合先の変更を取り込み、両方の変更を合わせてテストする。
- 通常の設定変更は game/ 内で完結する。新しい選手は game/settings.js の CHARS に追加し、同じ id で graphics/appearance.js に外見を登録する。写真の位置合わせは graphics/player.js の portraitFit を使う。既存IDや保存キーを変えるとセーブデータに影響する。
- 各ファイルは defer 付きの通常のスクリプト。index.html の順に共通スコープで実行する。トップレベルの名前を重複させない。main.js は最後に読み込む。画像パスは HTML 基準、動的 import は呼び出し元の JS 基準。
- 試合の状態は game/match.js の players、ball、score、state が中心。地面は x、y、ボールの高さは z、単位はメートル。描画側では (x,z,y) に変換する。入力・ルールから描画を呼ぶときは tennisView を使う。
- graphics/motion.js も選手の状態を読み、トス用の手の位置 lhW などを書き戻す。ショット名、座標、状態フィールドの変更は両担当で確認する。対戦時の送受信とリプレイの保存項目も確認する。

## 動作確認

リポジトリのルートで `node tennis-game/check.cjs` を実行する。続いてブラウザで次の項目を確認する。

- 通常起動からシングルスとダブルスを開始し、サーブ、返球、得点、メニューへの復帰を確認する。
- キャリア画面を開き、再読み込み後にも保存した進行状況を読めるか確認する。
- index.html に `?viewer=footwork`、`?viewer=serve`、`?viewer=fs`、`?viewer=face`、`?viewer=hands`、`?editor` を付けて確認する。
- 通信を変更したときは別のブラウザと対戦し、ホストとゲストの両方から確認する。
