"""여러 스크린샷을 한 장으로 붙여 눈으로 한 번에 확인."""
import sys
from PIL import Image
files = sys.argv[2:]
out = sys.argv[1]
cols = 4
imgs = [Image.open(f).convert("RGB") for f in files]
# 머리·몸통만 잘라 붙입니다(위 45%만)
crops = [im.crop((int(im.width*0.22), int(im.height*0.03), int(im.width*0.78), int(im.height*0.55))) for im in imgs]
w = max(c.width for c in crops); h = max(c.height for c in crops)
rows = (len(crops)+cols-1)//cols
sheet = Image.new("RGB", (cols*w, rows*h), "white")
for i, c in enumerate(crops):
    sheet.paste(c, ((i%cols)*w, (i//cols)*h))
sheet.save(out)
print(out, sheet.size, [f.split("/")[-1] for f in files])
