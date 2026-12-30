# 書き込みの部品（probe-web 0.7.0）に入っているRustのライブラリ（2026-12-30）

著作権表示を集めるための一覧。`python3 tools/make_notices.py`が、`tools/probe_crates.json`（名前、版、ハッシュ）にあるものをcrates.ioから取得し、
ライセンスの文章だけを`web/probe-licenses.txt`にまとめる。ライセンスのページからリンクしている。

- MITを選べるものはMITを選び、Apache-2.0の全文は省いた。同じ文章は1つにまとめた（220項目、133種類）
- パッケージにライセンスの文章が無いものは、元のリポジトリから取った（10個）。そこにも無い4個（`cbor-edn`・`hexfloat2`・`parse_int`の2つの版）は、作者の名前とライセンス名だけを書いた
- probe-webの版を上げるときは、`tools/probe_crates.json`とスクリプトの`OTHERS`を作り直す

- `Cargo.lock`（v0.7.0）の361個から、ビルドのときだけ使うもの、テスト用、WebAssembly以外の環境用、マクロを除いた**222個**。
  crates.ioのもの215個、probe-rsの改造版5個、probe-web自身2個
- 多めに数えている。機能の選択までは追っていないので、実際には入っていないものも含む。
  wasmの中の文字列で名前を確かめられたのは、crates.ioのもので80個（表の「確認」に○）。名前が出なくても、入っていないとは言えない
- crates.ioから取得する場合の大きさは、圧縮したファイルで合計23.3MB（いちばん大きいのは`espflash`の5.4MB）
- 表のほかに、Rustの標準ライブラリ（1.98.1、MIT/Apache-2.0）も入っている
- ライセンスと大きさはcrates.ioの登録内容、依存は`index.crates.io`とGitHubの`Cargo.toml`で調べた

## 気を付けるもの

- `alterable_logger`・`colored`・`serialport`はMPL-2.0。ソースの入手先を示す必要がある。使い方の制限にはならない
- Unicode-3.0（`icu_…`など15個と、`unicode-ident`の一部）、Zlib（`zlib-rs`）、BSD-3-Clause（`encoding_rs`の一部）は、それぞれの全文が要る
- GPL・LGPLのものは無い
- probe-rsには、各社のチップ用の書き込みプログラム（flash algorithm、198ファイル）も入っている。多くは各社のCMSIS-Packから作られたもので、
  probe-rsのREADMEとLICENSEには、元のライセンスの記載が無い（ほかの場所は調べきっていない）。A153用は`probe-rs/targets/MCXA.yaml`。
  ここまでさかのぼって整理するかは未決定

## 一覧

| 名前 | 版 | ライセンス | KB | 確認 |
|---|---|---|---:|:-:|
| addr2line | 0.24.2 | Apache-2.0 OR MIT | 39 |  |
| adler2 | 2.0.1 | 0BSD OR MIT OR Apache-2.0 | 13 |  |
| aho-corasick | 1.1.5 | Unlicense OR MIT | 184 | ○ |
| alterable_logger | 1.0.1 | MPL-2.0 | 9 |  |
| anyhow | 1.0.105 | MIT OR Apache-2.0 | 49 | ○ |
| arc-swap | 1.9.2 | MIT OR Apache-2.0 | 81 |  |
| async-mutex | 1.4.1 | Apache-2.0 OR MIT | 10 | ○ |
| base64 | 0.22.1 | MIT OR Apache-2.0 | 82 | ○ |
| base64 | 0.23.1 | MIT OR Apache-2.0 | 94 | ○ |
| bincode | 2.0.1 | MIT | 70 | ○ |
| bitfield | 0.19.5 | MIT OR Apache-2.0 | 20 |  |
| bitflags | 1.3.2 | MIT/Apache-2.0 | 23 |  |
| bitvec | 1.1.1 | MIT | 226 | ○ |
| block-buffer | 0.10.4 | MIT OR Apache-2.0 | 11 | ○ |
| block-buffer | 0.12.1 | MIT OR Apache-2.0 | 16 | ○ |
| bs58 | 0.5.1 | MIT/Apache-2.0 | 28 |  |
| bytemuck | 1.25.2 | Zlib OR Apache-2.0 OR MIT | 54 |  |
| byteorder | 1.5.0 | Unlicense OR MIT | 23 |  |
| bytes | 1.12.1 | MIT | 76 | ○ |
| cbor-edn | 0.0.6 | MIT OR Apache-2.0 | 82 | ○ |
| cfg-if | 1.0.5 | MIT OR Apache-2.0 | 10 |  |
| chrono | 0.4.45 | MIT OR Apache-2.0 | 241 |  |
| cobs | 0.3.0 | MIT OR Apache-2.0 | 16 |  |
| colored | 2.2.0 | MPL-2.0 | 35 |  |
| console_error_panic_hook | 0.1.7 | Apache-2.0/MIT | 507 | ○ |
| const-oid | 0.10.2 | Apache-2.0 OR MIT | 61 |  |
| cordyceps | 0.3.5 | MIT | 64 | ○ |
| cpp_demangle | 0.4.5 | MIT OR Apache-2.0 | 82 | ○ |
| crc32fast | 1.5.2 | MIT OR Apache-2.0 | 48 |  |
| crypto-common | 0.1.7 | MIT OR Apache-2.0 | 10 |  |
| crypto-common | 0.2.2 | MIT OR Apache-2.0 | 15 |  |
| csv | 1.4.0 | Unlicense/MIT | 889 |  |
| csv-core | 0.1.13 | Unlicense/MIT | 26 |  |
| data-encoding | 2.11.1 | MIT | 23 |  |
| data-encoding-macro | 0.1.21 | MIT | 4 |  |
| defmt | 1.1.1 | MIT OR Apache-2.0 | 34 |  |
| defmt-decoder | 1.1.0 | MIT OR Apache-2.0 | 42 | ○ |
| defmt-json-schema | 0.1.0 | MIT OR Apache-2.0 | 3 |  |
| defmt-parser | 1.0.0 | MIT OR Apache-2.0 | 11 | ○ |
| deku | 0.16.0 | MIT OR Apache-2.0 | 58 |  |
| deranged | 0.5.8 | MIT OR Apache-2.0 | 27 |  |
| digest | 0.10.7 | MIT OR Apache-2.0 | 20 | ○ |
| digest | 0.11.3 | MIT OR Apache-2.0 | 29 | ○ |
| dissimilar | 1.0.11 | Apache-2.0 | 32 |  |
| docsplay | 0.1.3 | MIT OR Apache-2.0 | 15 |  |
| dunce | 1.0.5 | CC0-1.0 OR MIT-0 OR Apache-2.0 | 8 |  |
| either | 1.18.0 | MIT OR Apache-2.0 | 22 |  |
| embedded-io | 0.4.0 | MIT OR Apache-2.0 | 13 |  |
| embedded-io | 0.6.1 | MIT OR Apache-2.0 | 13 |  |
| encode_unicode | 0.3.6 | MIT/Apache-2.0 | 46 |  |
| encoding_rs | 0.8.41 | (Apache-2.0 OR MIT) AND BSD-3-Clause | 552 |  |
| equivalent | 1.0.2 | Apache-2.0 OR MIT | 7 |  |
| esp-idf-part | 0.5.0 | MIT OR Apache-2.0 | 19 |  |
| espflash | 3.3.0 | MIT OR Apache-2.0 | 5383 | ○ |
| event-listener | 2.5.3 | Apache-2.0 OR MIT | 15 | ○ |
| fallible-iterator | 0.3.0 | MIT/Apache-2.0 | 20 |  |
| flate2 | 1.1.10 | MIT OR Apache-2.0 | 80 | ○ |
| form_urlencoded | 1.2.2 | MIT OR Apache-2.0 | 9 |  |
| funty | 2.0.0 | MIT | 13 |  |
| futures | 0.3.34 | MIT OR Apache-2.0 | 62 |  |
| futures-channel | 0.3.34 | MIT OR Apache-2.0 | 33 | ○ |
| futures-core | 0.3.34 | MIT OR Apache-2.0 | 15 |  |
| futures-executor | 0.3.34 | MIT OR Apache-2.0 | 19 |  |
| futures-io | 0.3.34 | MIT OR Apache-2.0 | 9 |  |
| futures-lite | 2.6.1 | Apache-2.0 OR MIT | 46 |  |
| futures-sink | 0.3.34 | MIT OR Apache-2.0 | 8 |  |
| futures-task | 0.3.34 | MIT OR Apache-2.0 | 11 |  |
| futures-util | 0.3.34 | MIT OR Apache-2.0 | 170 | ○ |
| generic-array | 0.14.7 | MIT | 16 |  |
| gimli | 0.29.0 | MIT OR Apache-2.0 | 276 |  |
| gimli | 0.31.1 | MIT OR Apache-2.0 | 280 | ○ |
| gloo-timers | 0.3.0 | MIT OR Apache-2.0 | 6 |  |
| hash32 | 0.2.1 | MIT OR Apache-2.0 | 11 |  |
| hash32 | 0.3.1 | MIT OR Apache-2.0 | 10 |  |
| hashbrown | 0.17.1 | MIT OR Apache-2.0 | 156 | ○ |
| heapless | 0.7.17 | MIT OR Apache-2.0 | 76 |  |
| heapless | 0.8.0 | MIT OR Apache-2.0 | 78 |  |
| heapless | 0.9.3 | MIT OR Apache-2.0 | 133 |  |
| hex | 0.4.3 | MIT OR Apache-2.0 | 13 |  |
| hexfloat2 | 0.1.3 | MIT | 9 |  |
| hybrid-array | 0.4.15 | MIT OR Apache-2.0 | 37 |  |
| icu_collections | 2.3.0 | Unicode-3.0 | 88 | ○ |
| icu_locale_core | 2.3.0 | Unicode-3.0 | 80 |  |
| icu_normalizer | 2.3.0 | Unicode-3.0 | 531 | ○ |
| icu_normalizer_data | 2.3.0 | Unicode-3.0 | 67 |  |
| icu_properties | 2.3.0 | Unicode-3.0 | 103 |  |
| icu_properties_data | 2.3.0 | Unicode-3.0 | 169 |  |
| icu_provider | 2.3.1 | Unicode-3.0 | 52 |  |
| idna | 1.1.0 | MIT OR Apache-2.0 | 149 | ○ |
| idna_adapter | 1.2.2 | Apache-2.0 OR MIT | 10 |  |
| ihex | 3.0.0 | MIT OR Apache-2.0 | 16 | ○ |
| indexmap | 2.14.2 | Apache-2.0 OR MIT | 103 | ○ |
| itertools | 0.14.0 | MIT OR Apache-2.0 | 153 | ○ |
| itoa | 1.0.18 | MIT OR Apache-2.0 | 16 |  |
| jep106 | 0.3.0 | MIT OR Apache-2.0 | 42 |  |
| jiff | 0.2.37 | Unlicense OR MIT | 674 |  |
| jiff-core | 0.1.1 | Unlicense OR MIT | 129 |  |
| js-sys | 0.3.105 | MIT OR Apache-2.0 | 113 | ○ |
| lazy_static | 1.5.0 | MIT OR Apache-2.0 | 14 | ○ |
| litemap | 0.8.3 | Unicode-3.0 | 35 |  |
| lock_api | 0.4.14 | MIT OR Apache-2.0 | 29 |  |
| log | 0.4.35 | MIT OR Apache-2.0 | 54 | ○ |
| maitake-sync | 0.2.2 | MIT | 104 | ○ |
| matchers | 0.2.0 | MIT | 7 |  |
| md-5 | 0.10.6 | MIT OR Apache-2.0 | 16 |  |
| md5 | 0.7.0 | Apache-2.0/MIT | 7 |  |
| memchr | 2.8.3 | Unlicense OR MIT | 99 | ○ |
| memmap2 | 0.9.11 | MIT OR Apache-2.0 | 35 |  |
| miette | 7.6.0 | Apache-2.0 | 114 |  |
| minimal-lexical | 0.2.1 | MIT/Apache-2.0 | 95 |  |
| miniz_oxide | 0.9.1 | MIT OR Zlib OR Apache-2.0 | 71 |  |
| multiversion_no_op | 1.0.0 | Apache-2.0 OR MIT | 6 |  |
| mutex-traits | 1.0.1 | MIT OR Apache-2.0 | 5 |  |
| mycelium-bitfield | 0.1.5 | MIT | 29 | ○ |
| nom | 7.1.3 | MIT | 118 |  |
| nu-ansi-term | 0.50.3 | MIT | 30 |  |
| num-bigint | 0.4.8 | MIT OR Apache-2.0 | 110 |  |
| num-conv | 0.2.2 | MIT OR Apache-2.0 | 7 |  |
| num-integer | 0.1.47 | MIT OR Apache-2.0 | 24 |  |
| num-traits | 0.2.19 | MIT OR Apache-2.0 | 52 | ○ |
| nusb | 0.2.7 | Apache-2.0 OR MIT | 116 | ○ |
| object | 0.36.7 | Apache-2.0 OR MIT | 330 | ○ |
| object | 0.41.1 | Apache-2.0 OR MIT | 504 | ○ |
| once_cell | 1.21.4 | MIT OR Apache-2.0 | 35 | ○ |
| parking_lot | 0.12.5 | MIT OR Apache-2.0 | 47 | ○ |
| parking_lot_core | 0.9.12 | MIT OR Apache-2.0 | 34 | ○ |
| parse_int | 0.6.0 | Apache-2.0/MIT/BSL-1.0/CC0-1.0 | 3 |  |
| parse_int | 0.9.0 | Apache-2.0/MIT/BSL-1.0/CC0-1.0 | 8 | ○ |
| peg | 0.8.6 | MIT | 25 |  |
| peg-runtime | 0.8.6 | MIT | 4 | ○ |
| percent-encoding | 2.3.2 | MIT OR Apache-2.0 | 12 | ○ |
| pin-project | 1.1.13 | Apache-2.0 OR MIT | 56 |  |
| pin-project-lite | 0.2.17 | Apache-2.0 OR MIT | 31 |  |
| pollster | 0.4.0 | Apache-2.0/MIT | 10 |  |
| portable-atomic | 1.15.0 | Apache-2.0 OR MIT | 203 |  |
| portable-atomic-util | 0.2.8 | Apache-2.0 OR MIT | 54 |  |
| postcard | 1.2.0 | MIT OR Apache-2.0 | 53 | ○ |
| postcard-rpc | 0.12.1 | MIT OR Apache-2.0 | 86 | ○ |
| postcard-schema | 0.2.6 | MIT OR Apache-2.0 | 24 |  |
| potential_utf | 0.1.6 | Unicode-3.0 | 10 |  |
| powerfmt | 0.2.0 | MIT OR Apache-2.0 | 15 |  |
| probe-rs | 改造版 1e3cfeb | MIT OR Apache-2.0 | – | ○ |
| probe-rs-debug | 改造版 1e3cfeb | MIT OR Apache-2.0 | – | ○ |
| probe-rs-rpc | 改造版 b33b226 | MIT OR Apache-2.0 | – | ○ |
| probe-rs-rpc-client | 改造版 b33b226 | MIT OR Apache-2.0 | – | ○ |
| probe-rs-target | 改造版 1e3cfeb | MIT OR Apache-2.0 | – |  |
| probe-web-core | 0.7.0 | MIT OR Apache-2.0 | – | ○ |
| probe-web-local | 0.7.0 | MIT OR Apache-2.0 | – | ○ |
| radium | 0.7.0 | MIT | 11 |  |
| regex | 1.13.1 | MIT OR Apache-2.0 | 157 | ○ |
| regex-automata | 0.4.18 | MIT OR Apache-2.0 | 629 | ○ |
| regex-syntax | 0.8.11 | MIT OR Apache-2.0 | 359 | ○ |
| rmp | 0.8.15 | MIT | 33 |  |
| rmp-serde | 1.3.1 | MIT | 34 |  |
| roxmltree | 0.20.0 | MIT OR Apache-2.0 | 55 | ○ |
| rustc-demangle | 0.1.28 | MIT/Apache-2.0 | 31 | ○ |
| ruzstd | 0.7.3 | MIT | 68 | ○ |
| ryu | 1.0.23 | Apache-2.0 OR BSL-1.0 | 53 |  |
| scopeguard | 1.2.0 | MIT OR Apache-2.0 | 12 |  |
| scroll | 0.12.0 | MIT | 24 |  |
| serde | 1.0.230 | MIT OR Apache-2.0 | 83 |  |
| serde-wasm-bindgen | 0.6.5 | MIT | 21 | ○ |
| serde_core | 1.0.230 | MIT OR Apache-2.0 | 62 | ○ |
| serde_json | 1.0.157 | MIT OR Apache-2.0 | 160 | ○ |
| serde_plain | 1.0.2 | MIT/Apache-2.0 | 11 |  |
| serde_with | 3.23.0 | MIT OR Apache-2.0 | 211 |  |
| serde_yaml | 0.9.34+deprecated | MIT OR Apache-2.0 | 65 | ○ |
| serialport | 4.10.1 | MPL-2.0 | 87 |  |
| sha2 | 0.10.9 | MIT OR Apache-2.0 | 29 | ○ |
| sha2 | 0.11.3 | MIT OR Apache-2.0 | 34 |  |
| sharded-slab | 0.1.7 | MIT | 58 | ○ |
| simd-adler32 | 0.3.10 | MIT | 19 |  |
| slab | 0.4.12 | MIT | 19 |  |
| smallvec | 1.16.1 | MIT OR Apache-2.0 | 33 | ○ |
| ssmarshal | 1.0.0 | MIT OR Apache-2.0 | 15 |  |
| stable_deref_trait | 1.2.1 | MIT OR Apache-2.0 | 8 |  |
| static_assertions | 1.1.0 | MIT OR Apache-2.0 | 18 |  |
| strum | 0.26.3 | MIT | 7 |  |
| svd-parser | 0.14.10 | MIT OR Apache-2.0 | 19 | ○ |
| svd-rs | 0.14.13 | MIT OR Apache-2.0 | 33 | ○ |
| tap | 1.0.1 | MIT | 11 |  |
| thiserror | 1.0.69 | MIT OR Apache-2.0 | 22 |  |
| thiserror | 2.0.20 | MIT OR Apache-2.0 | 29 |  |
| thread_local | 1.1.10 | MIT OR Apache-2.0 | 16 |  |
| time | 0.3.55 | MIT OR Apache-2.0 | 280 |  |
| time-core | 0.1.9 | MIT OR Apache-2.0 | 10 |  |
| tinystr | 0.8.4 | Unicode-3.0 | 25 |  |
| tinyvec | 1.13.3 | Zlib OR Apache-2.0 OR MIT | 60 |  |
| tokio | 1.54.2 | MIT | 988 | ○ |
| tokio-util | 0.7.20 | MIT | 150 | ○ |
| tracing | 0.1.45 | MIT | 92 |  |
| tracing-core | 0.1.36 | MIT | 64 | ○ |
| tracing-log | 0.2.0 | MIT | 18 |  |
| tracing-subscriber | 0.3.24 | MIT | 215 | ○ |
| tracing-wasm | 0.2.1 | MIT OR Apache-2.0 | 9 | ○ |
| twox-hash | 1.6.3 | MIT | 22 | ○ |
| typed-arena | 2.0.2 | MIT | 12 |  |
| typed-path | 0.11.0 | MIT OR Apache-2.0 | 108 | ○ |
| typenum | 1.20.1 | MIT OR Apache-2.0 | 105 |  |
| uf2-decode | 0.2.0 | MIT | 49 | ○ |
| unicode-ident | 1.0.26 | (MIT OR Apache-2.0) AND Unicode-3.0 | 48 |  |
| unicode-width | 0.1.14 | MIT OR Apache-2.0 | 272 |  |
| unsafe-libyaml | 0.2.11 | MIT | 62 | ○ |
| unty | 0.0.4 | MIT OR Apache-2.0 | 7 |  |
| url | 2.5.8 | MIT OR Apache-2.0 | 87 | ○ |
| utf8_iter | 1.0.4 | Apache-2.0 OR MIT | 10 |  |
| wasm-bindgen | 0.2.128 | MIT OR Apache-2.0 | 70 |  |
| wasm-bindgen-futures | 0.4.78 | MIT OR Apache-2.0 | 8 |  |
| wasm-bindgen-shared | 0.2.128 | MIT OR Apache-2.0 | 13 |  |
| web-sys | 0.3.105 | MIT OR Apache-2.0 | 682 | ○ |
| web-time | 1.1.0 | MIT OR Apache-2.0 | 18 | ○ |
| writeable | 0.6.4 | Unicode-3.0 | 31 |  |
| wyz | 0.5.1 | MIT | 19 | ○ |
| xmas-elf | 0.9.1 | Apache-2.0 OR MIT | 15 | ○ |
| yoke | 0.8.3 | Unicode-3.0 | 33 |  |
| zero | 0.1.3 | Apache-2.0 OR MIT | 4 | ○ |
| zerocopy | 0.8.57 | BSD-2-Clause OR Apache-2.0 OR MIT | 286 |  |
| zerofrom | 0.1.8 | Unicode-3.0 | 6 |  |
| zerotrie | 0.2.5 | Unicode-3.0 | 84 |  |
| zerovec | 0.11.8 | Unicode-3.0 | 131 |  |
| zlib-rs | 0.6.8 | Zlib | 216 | ○ |
| zmij | 1.0.23 | MIT | 29 |  |
