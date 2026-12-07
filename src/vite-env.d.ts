/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_AD_MODE?: string;
  readonly VITE_ADSENSE_CLIENT?: string;
  readonly VITE_ADSENSE_SLOT?: string;
  /** 서바이벌 MBTI 채점 API 주소(기본 https://api.hancum.com) */
  readonly VITE_SURVIVAL_API?: string;
  readonly DEV?: boolean;
  readonly PROD?: boolean;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
