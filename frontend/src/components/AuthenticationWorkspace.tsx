import {translate,useI18n,type Language} from '../i18n';
import {useEffect,useMemo,useRef,useState} from 'react';

type Props={baseUrl:string;light:boolean};
type HeightMessage={type:'pratyaksh:d2-height';height:number};

export function authenticationWorkspaceUrl(baseUrl:string,light:boolean,language:Language='en'):string{
  const root=baseUrl.replace(/\/$/,'');
  return `${root}/d2?embedded=1&theme=${light?'light':'dark'}${language==='en'?'':`&lang=${language}`}`;
}

export function AuthenticationWorkspace({baseUrl,light}:Props){
  const {language}=useI18n();
  const source=useMemo(()=>authenticationWorkspaceUrl(baseUrl,light,language),[baseUrl,light,language]);
  const [height,setHeight]=useState(980);
  const frame=useRef<HTMLIFrameElement>(null);

  useEffect(()=>{
    const expectedOrigin=new URL(source,window.location.href).origin;
    const receive=(event:MessageEvent<HeightMessage>)=>{
      if(event.source!==frame.current?.contentWindow||event.origin!==expectedOrigin||event.data?.type!=='pratyaksh:d2-height')return;
      const next=Number(event.data.height);
      if(Number.isFinite(next))setHeight(Math.max(320,Math.ceil(next)));
    };
    window.addEventListener('message',receive);
    return()=>window.removeEventListener('message',receive);
  },[source]);

  return <section className="authentication-workspace" aria-label={translate("Evidence authentication and tampering workspace")}>
    <iframe
      ref={frame}
      className="authentication-workspace-frame"
      src={source}
      title={translate("Evidence authentication and tampering workspace")}
      style={{height}}
    />
  </section>;
}
