# 名の推理室。

名前を一文字ずつ聞かずに、名前全体の文字の特徴・年代・漢字表記の傾向から読みを推理するクイズ。初回5問（複数選択あり）、必要なら追加3問ずつ（最大11問）。

- 35,705種類の読み
- 241,330通りの辞書上の読み・表記の組み合わせ
- JMnedict、KANJIDIC2、KRADFILE、日本人姓名辞書、NDL/Wikidata由来の集計
- ブラウザ内で完結。回答は保存・送信しない。サーバーやAPIキー不要

## 動かす

```sh
python -m http.server 8000 --directory docs
```

http://localhost:8000 を開く。最新版のブラウザが必要（gzip DecompressionStream）。静的サイトなので、GitHub Pagesにも対応する。公開版: https://quirune.github.io/namae-lab/ （main /docs）

## データと再構築

```sh
cd research
python download_public.py
python extract_jm.py
python model_v02.py
cp data/derived/model_public.json ../docs/model.json
python orthography.py
python pack_data.py
python build_kanji_parts.py
```

取得する辞書は `research/sources.json` にバージョン・SHA-256を固定。JMnedict更新時は `python download_public.py --refresh-jm`、KANJIDIC2は同じ公開リリースのチェックサムを更新・検証してから再構築。配信するファイルはgzip分割済み（約1.9 MB）。平文データは生成物として無視する。

読みのモデルは CC BY-SA 4.0、漢字表記の派生分布も同ライセンス。JMnedict・KANJIDIC2・KRADFILEはEDRDG、Japanese Personal Name DatasetはMIT、WikidataはCC0。KRADFILE は Michael Raine、James Breen および EDRDG のデータで、固定した出典とチェックサムは sources.json に記載。詳細は [出典・プライバシー](https://quirune.github.io/namae-lab/#privacy)。アプリのソースコードの追加ライセンスは未指定。辞書の件数は実人数ではない。年代別の代理標本にも偏りがあり、Wikipedia/Wikidata由来の情報とNDL由来の情報は重複し得る。

## 推定方式と制約

- 年代と性別は公開辞書・年代別代理集計から事前重みを作るために使用する（性別で名前を排除しない）。
- 名前全体のひらがなの形、濁点・小さい文字・繰り返し、身近な言葉との共通点、漢字の文字数や目に見える部品など、簡単な選択式の質問を適応的に選ぶ。文字位置を指定して行や段、その文字自体を尋ねることはない。
- 複数選択では一致候補を優先し、チェックの過不足が1〜2個ある候補もそれぞれ低い重みで残す。漢字表記については読み・表記の集計に基づく尤度を平滑化する。
- 「違う」と答えた名前は、そのプレイ内で候補から除く。
- 推定順位は校正済み確率ではない。母音の分析・口の動き・漢字の画数は尋ねない。分かりにくい場合はどの質問もスキップできる。

## 精度検証

Baby Calendar由来の2008–2022年の読み・表記ペア集計15,058件から、出現数に応じて乱数シード20261219で1,200件（評価コーパス全体の読みの出現数が5回以下のもの240件）を抽出。正確な回答を仮定した模擬検証、追加質問はそれ以前の正解を含む累積結果。

| 問数 | 1位 | 5位以内 | 少数名1位 | 少数名5位以内 |
|---|---:|---:|---:|---:|
| 5 | 64.5% | 88.4% | 27.9% | 66.3% |
| 最大8 | 78.7% | 95.3% | 48.8% | 82.9% |
| 最大11 | 79.3% | 95.5% | 50.4% | 83.8% |

実際の利用者での検証は未実施。上記は独立した最終テストでも全国人口の代表値でもない。希少名の精度は改善余地がある。データの利用条件を優先し、研究用出生集計はモデル学習や公開資料に含めていない。

研究利用が許可されている場合のみ、[Japanese Given Names](https://compling.upol.cz/namae/) のペア集計を `research/data/raw/bc_both.tsv` に配置。平文モデルを再構築した後、researchから `python prepare_paired.py --size 1200 --seed 20261219 && node evaluation/eval_paired.cjs`。研究用の原データや中間ファイルは再配布しない。検証結果は `docs/benchmark.json` に集計値だけを収録。単体テストは `node research/evaluation/test_engine.cjs`。

次の改善候補：許可を得た実ユーザーの匿名・任意協力による名前の頻度と質問有効性の検証。
