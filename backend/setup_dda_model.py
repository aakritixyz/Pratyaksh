"""Install the pinned public DDA backbone; the small Pratyaksh head is bundled."""
import argparse,shutil,urllib.request
from pathlib import Path
from dda_detector import CHECKPOINT,SHA256,load_adapted_head
from detector import _sha256
URL='https://huggingface.co/Junwei-Xi/Dual-Data-Alignment/resolve/4390d9023899196b437480bb6a441915ef5d816c/DDA_ckpt.pth'
def main():
    p=argparse.ArgumentParser();p.add_argument('--checkpoint',type=Path,help='Copy a previously downloaded checkpoint instead of downloading it')
    args=p.parse_args();CHECKPOINT.parent.mkdir(parents=True,exist_ok=True)
    load_adapted_head()
    if CHECKPOINT.is_file() and _sha256(CHECKPOINT)==SHA256:
        print('DDA backbone and Pratyaksh classifier verified.');return
    temp=CHECKPOINT.with_suffix('.partial')
    try:
        if args.checkpoint:shutil.copyfile(args.checkpoint,temp)
        else:
            print('Downloading pinned DDA backbone (about 1.26 GB)…',flush=True)
            with urllib.request.urlopen(URL,timeout=90) as source,temp.open('wb') as target:shutil.copyfileobj(source,target)
        if _sha256(temp)!=SHA256:raise ValueError('DDA checkpoint checksum mismatch; not installed')
        temp.replace(CHECKPOINT)
    finally:temp.unlink(missing_ok=True)
    print('DDA backbone and Pratyaksh classifier verified.')
if __name__=='__main__':main()
