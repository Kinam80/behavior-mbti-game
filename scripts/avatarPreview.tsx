/**
 * 아바타 작화 미리보기 — 아바타 SVG 를 한 장의 HTML 로 렌더해 눈으로 확인합니다.
 *
 *   npx esbuild scripts/avatarPreview.tsx --bundle --platform=node --format=cjs --outfile=/tmp/av.cjs \
 *     --loader:.tsx=tsx --jsx=automatic --external:react --external:react-dom
 *   node /tmp/av.cjs > preview-shots/avatar-art/preview.html
 */
import { renderToStaticMarkup } from "react-dom/server";
import type { AvatarParts } from "../src/lib/taerinAvatar";
import { AVATAR_DEFAULT_PARTS, BACKGROUND_GRADIENTS } from "../src/lib/taerinAvatar";
import { AvatarBackdrop, TaerinAvatarArt } from "../src/components/TaerinAvatarArt";

const parts = (over: Partial<AvatarParts>): AvatarParts => ({ ...AVATAR_DEFAULT_PARTS, ...over });

interface Cell {
  title: string;
  parts: AvatarParts;
}

const cells: Cell[] = [
  { title: "기본 여자", parts: parts({}) },
  { title: "공주 드레스", parts: parts({ outfit: "princess", outfitColor: "pink", accessory: "tiara", back: "angel", hand: "wand", background: "starlight" }) },
  { title: "아이돌", parts: parts({ outfit: "idol", outfitColor: "lavender", accessory: "star-band", back: "fairy", background: "aurora" }) },
  { title: "마법소녀", parts: parts({ outfit: "magical", outfitColor: "sky", accessory: "cat-ears", back: "fairy", hand: "wand", background: "starlight" }) },
  { title: "개량 한복", parts: parts({ outfit: "hanbok", outfitColor: "rose", accessory: "bunny-ears", background: "cherry" }) },
  { title: "프레피 가디건", parts: parts({ outfit: "cardigan", outfitColor: "cream", accessory: "beret", background: "mint" }) },
  { title: "데님 자켓", parts: parts({ outfit: "denim", outfitColor: "sky", accessory: "cap", background: "peach" }) },
  { title: "멜빵 바지", parts: parts({ outfit: "overalls", outfitColor: "navy", hairColor: "caramel", background: "lavender" }) },
  { title: "원피스", parts: parts({ outfit: "dress", outfitColor: "mint", background: "heart" }) },
  { title: "코트", parts: parts({ outfit: "coat", outfitColor: "black", background: "sunset" }) },
  { title: "교복", parts: parts({ outfit: "sailor", outfitColor: "navy", background: "sky" }) },
  { title: "후드", parts: parts({ outfit: "hoodie", outfitColor: "lavender", accessory: "headphones", background: "night" }) },

  { title: "긴 생머리", parts: parts({ hair: "long" }) },
  { title: "물결 웨이브", parts: parts({ hair: "wave" }) },
  { title: "트윈테일", parts: parts({ hair: "twin", hairColor: "pink" }) },
  { title: "포니테일", parts: parts({ hair: "pony", hairColor: "caramel" }) },
  { title: "단발", parts: parts({ hair: "bob" }) },
  { title: "단발 C컬", parts: parts({ hair: "bobcurl" }) },
  { title: "땋은 머리", parts: parts({ hair: "braid" }) },
  { title: "숏컷(남)", parts: parts({ gender: "boy", hair: "short", outfit: "hoodie" }) },
  { title: "댄디 컷(남)", parts: parts({ gender: "boy", hair: "dandy", outfit: "cardigan", outfitColor: "navy" }) },
  { title: "가르마 펌(남)", parts: parts({ gender: "boy", hair: "swept", outfit: "coat" }) },
  { title: "울프 컷(남)", parts: parts({ gender: "boy", hair: "wolf", outfit: "denim" }) },

  { title: "반짝반짝", parts: parts({ eyes: "sparkle" }) },
  { title: "별빛 눈동자", parts: parts({ eyes: "star" }) },
  { title: "고양이상", parts: parts({ eyes: "cat", mouth: "small" }) },
  { title: "웃는 눈", parts: parts({ eyes: "happy", mouth: "grin" }) },
  { title: "윙크", parts: parts({ eyes: "wink", mouth: "open" }) },
  { title: "동그란 눈", parts: parts({ eyes: "round", mouth: "pout" }) },
  { title: "차분한 눈", parts: parts({ eyes: "calm" }) },
  { title: "해맑은 웃음", parts: parts({ mouth: "grin" }) },

  { title: "남자 카디건", parts: parts({ gender: "boy", outfit: "cardigan", hair: "dandy", accessory: "glasses" }) },
  { title: "남자 교복", parts: parts({ gender: "boy", outfit: "sailor", hair: "short" }) },
  { title: "남자 코트", parts: parts({ gender: "boy", outfit: "coat", hair: "swept" }) },
  { title: "남자 한복", parts: parts({ gender: "boy", outfit: "hanbok", outfitColor: "navy", hair: "dandy" }) },
  { title: "남자 체육복", parts: parts({ gender: "boy", outfit: "gym", hair: "wolf", outfitColor: "red" }) },
  { title: "어두운 피부", parts: parts({ skin: "deep", background: "starlight" }) },
  { title: "태닝 피부", parts: parts({ skin: "tan", hairColor: "black" }) },
  { title: "은발", parts: parts({ hairColor: "silver", background: "lavender" }) },
  { title: "보랏빛 머리", parts: parts({ hairColor: "violet", background: "aurora" }) },
];

function card(cell: Cell): string {
  const gradient = BACKGROUND_GRADIENTS[cell.parts.background] ?? BACKGROUND_GRADIENTS.sky;
  const art = renderToStaticMarkup(
    <TaerinAvatarArt parts={cell.parts} className="figure" label={cell.title} />,
  );
  const backdrop = renderToStaticMarkup(
    <AvatarBackdrop background={cell.parts.background} className="backdrop" />,
  );
  return `<figure class="card" style="background:linear-gradient(180deg, ${gradient[0]} 0%, ${gradient[1]} 100%)">
    ${backdrop}
    ${art}
    <figcaption>${cell.title}</figcaption>
  </figure>`;
}

const html = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<style>
  body { margin: 0; padding: 16px; background: #f4f1fb; font-family: -apple-system, "Apple SD Gothic Neo", sans-serif; }
  .grid { display: grid; grid-template-columns: repeat(6, 150px); gap: 10px; }
  .card { margin: 0; position: relative; width: 150px; height: 212px; border-radius: 18px; overflow: hidden;
          display: flex; flex-direction: column; align-items: flex-end; justify-content: flex-end;
          box-shadow: 0 10px 20px -16px rgba(90, 70, 160, 0.9); border: 1px solid rgba(255,255,255,0.7); }
  .backdrop { position: absolute; inset: 0; width: 100%; height: 100%; }
  .figure { position: relative; width: 150px; height: 212px; margin-bottom: -14px; }
  figcaption { position: absolute; left: 6px; bottom: 5px; font-size: 9px; font-weight: 800; color: #4a3f6b;
               background: rgba(255,255,255,0.82); padding: 1px 5px; border-radius: 6px; }
</style></head>
<body><div class="grid">${cells.map(card).join("\n")}</div></body></html>`;

process.stdout.write(html);
