import re,json,statistics,sys,itertools,decimal
from pathlib import Path
D=decimal.Decimal
def rnd(x):return int(D(str(x)).quantize(D('1'),rounding=decimal.ROUND_HALF_UP))
def tup(s):return tuple(float(x.strip('° ')) for x in s.strip('()').split(','))
def check(x):
 q=x['question']; a=x['options'][x['answer']];t=x['topic'];n=[int(v) for v in re.findall(r'-?\d+',q)]; pos=lambda: [int(v) for v in re.findall(r'\d+',q)];
 if t=='Lượng tử':v=2**n[0]
 elif t=='Dung lượng':v=n[1]*n[2]*3
 elif t=='Pixel':v=n[0]*n[1]
 elif t=='Âm bản':v=255-n[-1]
 elif t=='Trượt histogram':v=min(255,n[0]+n[1])
 elif t=='Số học':
  if q.startswith('Cộng'):v=min(255,n[-2]+n[-1])
  else:v=max(0,n[-2]-n[-1])
 elif t=='Tương phản':v=rnd((n[4]-n[0])*255/(n[1]-n[0]))
 elif t=='Histogram':v=rnd(D(n[0])/D(n[1])*D(255))
 elif t=='Trung bình':v=(n[-2]*8+n[-1])/9
 elif t=='Trung vị':v=statistics.median(n[1:])
 elif t=='Sobel':v=4*(n[-1]-n[-3])
 elif t=='Laplace':v=4*(n[-2]-n[-1])
 elif t=='Isodata':v=(n[0]+n[1])/2
 elif t=='Hough':return tup(a)==tuple(n[:2])
 elif t=='K-means':v=statistics.mean(n[-3:])
 elif t=='Pooling':
  if q.startswith('Max'):v=max(n[-4:])
  else:return a==f'{n[0]//2}×{n[1]//2}'
 elif t=='Tỷ lệ nén':v=n[0]/n[1]
 elif t=='RLE':
  s=re.search(r'chuỗi ([WB]+)',q).group(1);return a==''.join(str(len(list(g)))+k for k,g in itertools.groupby(s))
 elif t=='DPCM':
  if q.startswith('DPCM'):return json.loads(a)==[n[0]]+[b-a for a,b in zip(n,n[1:])]
  else:v=sum(n[:4])
 elif t=='ROI':return a==f'{n[1]-n[0]}×{n[3]-n[2]}'
 elif t=='KMeans TH':v=n[0]*n[1]
 elif t=='Đếm xu':v=abs(n[0]-n[1])
 elif t=='Gamma':v=round((n[0]/n[1])**2,2)
 elif t=='CMY':return tup(a)==tuple(round(1-c/255,4) for c in n[:3])
 elif t=='HSV':return tup(a)==(120,1,round(n[1]/255,4))
 elif t=='Fourier':v=statistics.mean(n[2:6])
 elif t=='Huffman':v=n[-3]+2*(n[-2]+n[-1])
 elif t=='Đa ngưỡng':v=n[0]+1
 elif t=='Unsharp':v=n[0]+n[2]*(n[0]-n[1])
 else:raise ValueError(t)
 return float(a)==float(v)
if __name__=='__main__':
 path=Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parent.parent/'data/ark-quiz-bank.json'
 bank=json.loads(path.read_text(encoding='utf-8'));items=[x for x in bank if x['origin']=='Bài vận dụng từ công thức'];bad=[]
 for x in items:
  try:
   if not check(x):bad.append((x['id'],x['topic'],x['question'],x['options'][x['answer']]))
  except Exception as e:bad.append((x['id'],x['topic'],str(e)))
 if bad:print('FAIL:',*bad,sep='\n');sys.exit(1)
 print(f'[PASS] {len(items)} câu vận dụng được tính lại độc lập từ dữ kiện.')
