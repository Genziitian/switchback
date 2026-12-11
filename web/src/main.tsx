import { createRoot } from 'react-dom/client';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import { useEffect, useState } from 'react';
import App from './App';
import Landing from './components/Landing';
import './styles.css';
import './landing.css';

// #/v2 is the landing page (on trial); every other hash is the app, so existing links keep working.
const isLanding = () => /^#\/v2(\?|$)/.test(location.hash);
function Root() {
  const [landing, setLanding] = useState(isLanding());
  useEffect(() => {
    const f = () => setLanding(isLanding());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return landing ? <Landing /> : <App />;
}
createRoot(document.getElementById('root')!).render(<Root />);
