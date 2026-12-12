from fonts import font
from PIL import Image,ImageDraw
im=Image.new('RGBA',(720,1280))
d=ImageDraw.Draw(im)
for j in range(785,1280):
 v=min(1,(j-785)/253)
 d.line((0,j,720,j),fill=(2,10,20,int(176*v)))
d.text((360,938),'We did it, Mom.',font=font(54,'Georgia Italic'),fill='#fff4df',anchor='mm')
d.line((334,1008,386,1008),fill='#eda756',width=2)
d.text((360,1058),'D A W N W R I T T E N',font=font(19,'Arial Bold'),fill='#ecd6af',anchor='mm')
im.save('title.png')
