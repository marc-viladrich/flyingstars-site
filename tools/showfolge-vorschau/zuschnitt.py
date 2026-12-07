import subprocess, sys, numpy as np
src, dst = sys.argv[1], sys.argv[2]
CRF = sys.argv[3] if len(sys.argv) > 3 else '27'; OW = int(sys.argv[4]) if len(sys.argv) > 4 else 960; OH = OW * 9 // 16 // 2 * 2
w, h = map(int, subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=p=0',src]).decode().split(','))
raw = subprocess.check_output(['ffmpeg','-v','error','-i',src,'-vf','fps=4,format=gray','-f','rawvideo','-'])
fr = np.frombuffer(raw, np.uint8).reshape(-1, h, w)
acc = (fr > 60).sum(0)  # how often a pixel is lit
mask = acc >= 2
ys, xs = np.nonzero(mask)
# robust box: drop the sparse outer 0.5 % (cloud dots)
x0, x1 = np.percentile(xs, [0.5, 99.5]); y0, y1 = np.percentile(ys, [0.5, 99.5])
cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
bw, bh = (x1 - x0) * 1.22, (y1 - y0) * 1.30
if bw / bh < 16 / 9: bw = bh * 16 / 9
else: bh = bw * 9 / 16
bw, bh = min(bw, w), min(bh, h)
if bw / bh > 16 / 9: bw = bh * 16 / 9
else: bh = bw * 9 / 16
X = int(max(0, min(w - bw, cx - bw / 2))); Y = int(max(0, min(h - bh, cy - bh / 2)))
bw, bh = int(bw) // 2 * 2, int(bh) // 2 * 2
print(dst, 'crop', bw, bh, X, Y)
subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-i',src,'-map','0:v:0','-an','-sn','-dn','-map_metadata','-1',
  '-vf',f'crop={bw}:{bh}:{X}:{Y},scale={OW}:{OH}:flags=lanczos,setsar=1,fps=25','-c:v','libx264','-preset','slow','-crf',CRF,'-threads','2',
  '-pix_fmt','yuv420p','-movflags','+faststart','-y',dst], check=True)
