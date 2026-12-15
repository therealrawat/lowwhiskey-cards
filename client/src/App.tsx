import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { LandingPage } from './pages/LandingPage';
import { SinglePlayerPage } from './pages/SinglePlayerPage';
import { KlondikeGame } from './games/solitaire/KlondikeGame';
import { MultiplayerPage } from './pages/MultiplayerPage';
import { RoomPage } from './pages/RoomPage';
import { PreviewPage } from './pages/PreviewPage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/single-player/klondike" element={<KlondikeGame />} />
        <Route path="/multiplayer/room/:roomCode" element={<RoomPage />} />
        <Route element={<Layout />}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/single-player" element={<SinglePlayerPage />} />
          <Route path="/multiplayer" element={<MultiplayerPage />} />
          <Route path="/preview" element={<PreviewPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
