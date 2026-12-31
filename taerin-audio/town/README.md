# 🎵 태린이 마을 길 — 3D 마을 소리 (6종)

3D 마을 길(`TaerinWorld3D`)에서 나는 **배경음악 · 발자국 · 차 · 비 · 바람** 소리입니다.
모두 **CC0 1.0(퍼블릭 도메인 기여)** 이라 출처 표기 없이 상업적으로도 쓸 수 있습니다.
원본에서 구간을 자르고 페이드·음량만 맞췄고, 임시 전자음은 하나도 없습니다.

| 파일 | 들리는 소리 | 원본(출처) | 만든 사람 | 라이선스 | 편집 |
| --- | --- | --- | --- | --- | --- |
| `bgm-loop.mp3` | 마림바·퍼커션이 또각또각, 밝고 발랄한 마을 루프 (18.06초, 끊김 없이 반복) | [freesound.org/s/425971](https://freesound.org/s/425971/) — *BirdFish Happy Loop.mp3* | pinkinblue | CC0 1.0 | 원본 18.06초 전체, 모노 44.1kHz 80kbps |
| `step-road.mp3` | 아스팔트·돌길 위 운동화 발소리 5발 | [freesound.org/s/637556](https://freesound.org/s/637556/) — *footsteps shoes walk road asphalt hard.flac* | kyles | CC0 1.0 | 5.45~7.95초, 70Hz 하이패스, 피크 −2.5dBFS |
| `step-grass.mp3` | 마른 풀·잔디를 밟는 가볍고 바스락한 발소리 4발 | [freesound.org/s/682128](https://freesound.org/s/682128/) — *Footsteps Grass.wav* | HenKonen | CC0 1.0 | 2.50~5.00초, 80Hz 하이패스, 피크 −2.7dBFS |
| `traffic.mp3` | 아주 멀리서 차 한 대가 스윽 지나가는 소리 | [freesound.org/s/268865](https://freesound.org/s/268865/) — *car passing by in distance* | PhilllChabbb | CC0 1.0 | 원본 전체, 60Hz 하이패스, −23.4 LUFS |
| `rain.mp3` | 잔잔하게 보슬보슬 내리는 비 | [freesound.org/s/573335](https://freesound.org/s/573335/) — *Soft Rain Ambience* | visionear | CC0 1.0 | 69.8~73.6초, 50Hz 하이패스, −22.5 LUFS |
| `wind.mp3` | 나뭇잎이 사각사각 스치는 바람 | [freesound.org/s/570759](https://freesound.org/s/570759/) — *Leaves Rustling* | ericnorcross81 | CC0 1.0 | 7.48~11.28초, 50Hz 하이패스, −21.9 LUFS |

- 라이선스 원문: <https://creativecommons.org/publicdomain/zero/1.0/>
- 6종은 주인(권기남 님)이 미리듣기(`downloads/taerin-town-sfx/preview-town-sfx.mp3`)를 직접 듣고
  고른 것입니다 — 차례대로 BGM 2번 · 아스팔트 발자국 1번 · 풀밭 발자국 2번 · 차 1번 · 비 1번 · 바람 2번.
- 배경음악은 미리듣기용 6초 하이라이트가 아니라 **원본 18초 루프 전체**를 다시 받아 넣었습니다.
- 음량은 코드(`src/lib/taerinWorldMix.ts`)에서 전체 음량 슬라이더(기본 50%)에
  BGM 0.25 · 발자국 0.25 · 차/비/바람 0.20 만큼만 곱해 **은은하게** 들리도록 맞춥니다.
- 음원을 바꾸거나 새로 넣을 때는 이 표에 출처·라이선스를 먼저 적어 주세요.
