import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/500.css';
import '@fontsource/alegreya-sans/700.css';
import '@fontsource/grenze-gotisch/600.css';
import '@fontsource/grenze/600.css';
import '@fontsource/young-serif/400.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AppGuard } from './app-guard';
import { AppPage } from './apps/app-page';
import { DesignPage } from './design/design-page';
import { Editor } from './editor';
import { LivePage } from './live-page';
import { MadePage } from './made/made-page';
import { WelcomePage } from './welcome/welcome-page';
import './style.css';
import './dropdown.css';

const publicId = /^\/live\/([A-Za-z0-9_-]+)\/?$/.exec(location.pathname)?.[1];
const pageId = /^\/p\/([A-Za-z0-9_-]+)\/?$/.exec(location.pathname)?.[1];
const madeId = /^\/made\/([A-Za-z0-9_-]+)\/?$/.exec(location.pathname)?.[1];
const appId = /^\/a\/([A-Za-z0-9_-]+)\/?$/.exec(location.pathname)?.[1];
const designId = /^\/d\/([A-Za-z0-9_-]+)\/?$/.exec(location.pathname)?.[1];

createRoot(document.getElementById('root')!).render(<StrictMode><AppGuard>{madeId ? <MadePage madeId={madeId} /> : appId ? <AppPage pageId={appId} /> : designId ? <DesignPage pageId={designId} /> : publicId ? <LivePage publicId={publicId} /> : pageId ? <Editor pageId={pageId} /> : <WelcomePage />}</AppGuard></StrictMode>);
