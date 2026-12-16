# 名の推理室。

名前を一文字ずつ聞かずに、名前全体の音・年代・漢字表記の傾向から読みを推理するクイズ。初回5問、必要なら追加3問ずつ（最大11問）。

- 35,705種類の読み
- 241,330通りの辞書上の読み・表記の組み合わせ
- JMnedict、KANJIDIC2、日本人姓名辞書、NDL/Wikidata由来の集計
- ブラウザ内で完結。回答は保存・送信しない。サーバーやAPIキー不要

## 動かす

```sh
python -m http.server 8000 --directory docs
```

http://localhost:8000 を開く。最新版のブラウザが必要（gzip DecompressionStream）。静的サイトなので、GitHub Pagesにも対応する。Pagesの公開設定は未変更。公開する場合は Settings → Pages で main /docs を選択する。

## データと再構築

```sh
cd research
python download_public.py
python extract_jm.py
python model_v02.py
cp data/derived/model_public.json ../docs/model.json
python orthography.py
python pack_data.py
```

取得する辞書は `research/sources.json` にバージョン・SHA-256を固定。JMnedict更新時は `python download_public.py --refresh-jm`、KANJIDIC2は同じ公開リリースのチェックサムを更新・検証してから再構築。配信するファイルはgzip分割済み（約1.6 MB）。平文データは生成物として無視する。

読みのモデルは CC BY-SA 4.0、漢字表記の派生分布も同ライセンス。JMnedict・KANJIDIC2はEDRDG、Japanese Personal Name DatasetはMIT、WikidataはCC0。詳細は [出典・ライセンス](docs/licenses.html)。アプリのソースコードの追加ライセンスは未指定。辞書の件数は実人数ではない。年代別の代理標本にも偏りがあり、Wikipedia/Wikidata由来の情報とNDL由来の情報は重複し得る。

## 推定方式と制約

- 年代・性別は事前重みだけに使用（性別で候補を排除しない）。
- 質問は名前全体の特性から選ぶ。指定位置の文字、行・段、最初の文字そのものは聞かない。
- 読みの特徴の分割と、漢字表記の候補から計算した回答の尤度を併用する。漢字表記の曖昧さには小さな平滑化を入れる。候補を1つずつ排除するのではなく、表記が辞書にない名前も残す。
- 推定順位は確率の校正済みスコアではない。
- 意味カテゴリや画数の区分は判断が曖昧な場合がある。質問はスキップ可。

## 検証（v0.3、2026-12-16）

旧方式 v0.2 は文字位置を直接聞くため高精度だったが、今回はゲーム性を優先してこの方式を禁止した。旧方式の正答率は新方式には適用できない。

Baby Calendar由来の読み・表記ペア（2008–2022年）15,058件から出現数で重み付き抽出した450件（読みが全コーパスで5回以下のもの107件）で、正確な回答を仮定したシミュレーション：

| 問数 | 1位 | 5位以内 | 少数名1位 | 少数名5位以内 |
|---|---:|---:|---:|---:|
| 5 | 7.8% | 20.4% | 0.0% | 5.6% |
| 最大8 | 19.8% | 54.4% | 5.6% | 22.4% |

実際の利用者での検証は未実施。上記は独立した最終テストでも全国人口の代表値でもない。希少名の精度は大きな改善余地がある。データの利用条件を優先し、研究用出生集計はモデル学習や公開資料に含めていない。

研究利用が許可されている場合のみ、[Japan Given Names](https://compling.upol.cz/namae/) のペア集計を `research/data/raw/bc_both.tsv` に配置。平文モデルを再構築した後、researchから `python prepare_paired.py --size 450 && node evaluation/eval_paired.cjs`。研究用の原データや中間ファイルは再配布しない。検証結果は `docs/benchmark.json` に集計値だけを収録。

次の改善候補：許可を得た実ユーザーの匿名・任意協力による名前の頻度と質問有効性の検証。
