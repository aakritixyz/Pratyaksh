import {useEffect,useMemo,useState} from 'react';

type Props={baseUrl:string;light:boolean};
type HeightMessage={type:'pratyaksh:d2-height';height:number};

export function authenticationWorkspaceUrl(baseUrl:string,light:boolean):string{
  const root=baseUrl.replace(/\/$/,'');
  return `${root}/d2?embedded=1&theme=${light?'light':'dark'}`;
}

export function AuthenticationWorkspace({baseUrl,light}:Props){
  const source=useMemo(()=>authenticationWorkspaceUrl(baseUrl,light),[baseUrl,light]);
  const [height,setHeight]=useState(980);

  useEffect(()=>{
    const expectedOrigin=new URL(source,window.location.href).origin;
    const receive=(event:MessageEvent<HeightMessage>)=>{
      if(event.origin!==expectedOrigin||event.data?.type!=='pratyaksh:d2-height')return;
      const next=Number(event.data.height);
      if(Number.isFinite(next))setHeight(Math.max(680,Math.min(2600,Math.ceil(next))));
    };
    window.addEventListener('message',receive);
    return()=>window.removeEventListener('message',receive);
  },[source]);

  return <section className="authentication-workspace panel" aria-label="Evidence authentication and tampering workspace">
    <iframe
      className="authentication-workspace-frame"
      src={source}
      title="Evidence authentication and tampering workspace"
      style={{height}}
    />
  </section>;
}
