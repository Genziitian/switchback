import { createRoot } from 'react-dom/client';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import { useEffect, useState } from 'react';
import App from './App';
import Landing from './components/Landing';
import Landing3 from './components/Landing3';
import './styles.css';
import './landing.css';
import './landing3.css';

// #/v2 and #/v3 are landing pages on trial; every other hash is the app, so existing links keep working.
const page = () => (/^#\/v3(\?|$)/.test(location.hash) ? 'v3' : /^#\/v2(\?|$)/.test(location.hash) ? 'v2' : 'app');
function Root() {
  const [which, setWhich] = useState(page());
  useEffect(() => {
    const f = () => setWhich(page());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return which === 'v3' ? <Landing3 /> : which === 'v2' ? <Landing /> : <App />;
}
createRoot(document.getElementById('root')!).render(<Root />);
