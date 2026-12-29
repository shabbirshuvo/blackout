# Downloads the free models and the newspaper sentences that we compare with (about 500 MB, into cache/).
cd "$(dirname "$0")" && source ../scripts/env.sh
HF=https://huggingface.co
get() { [ -s "cache/models/$3" ] || curl -fL --create-dirs --retry 5 --retry-all-errors -C - -o "cache/models/$3" "$HF/$1/resolve/main/$2"; }
for size in small medium large; do
  for file in onnx/model_q4.onnx tokenizer.json config.json; do get newmean-ai/pii-$size $file newmean-$size/$file; done
done
if [ "$1" = all ]; then
  for file in model_int8.onnx tokenizer.json config.json; do get Wismut/nym-pii-multilingual-small int8/$file nym-int8/int8/$file; done
  for file in onnx/model_quantized.onnx tokenizer.json config.json; do get bardsai/eu-pii-anonimization-multilang $file bardsai/$file; done
fi
[ -s cache/germeval_test.parquet ] || curl -fL -o cache/germeval_test.parquet "$HF/datasets/GermanEval/germeval_14/resolve/refs%2Fconvert%2Fparquet/germeval_14/test/0000.parquet"
if [ "$1" = train ]; then
  # For training only (1 GB). Afterwards: lab.lexicon, lab.shrink, lab.train_data, lab.train
  for file in model.safetensors tokenizer.json config.json; do get intfloat/multilingual-e5-small $file e5-small/$file; done
  WIKI=$HF/datasets/wikimedia/wikipedia/resolve/main
  mkdir -p cache/wiki
  [ -s cache/wiki/de10.parquet ] || curl -fL -o cache/wiki/de10.parquet $WIKI/20231101.de/train-00010-of-00020.parquet
  [ -s cache/wiki/simple.parquet ] || curl -fL -o cache/wiki/simple.parquet $WIKI/20231101.simple/train-00000-of-00001.parquet
  for part in train validation; do
    [ -s cache/germeval_$part.parquet ] || curl -fL -o cache/germeval_$part.parquet "$HF/datasets/GermanEval/germeval_14/resolve/refs%2Fconvert%2Fparquet/germeval_14/$part/0000.parquet"
  done
fi
uv run python -m lab.build_news
