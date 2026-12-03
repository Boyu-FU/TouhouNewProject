import { useEffect } from 'react';
import { Layout } from './components/Layout';
import { GameScreen } from './components/GameScreen';
import { useGameStore } from './store/useGameStore';

export default function App() {
  const load = useGameStore(s => s.load);
  useEffect(() => { load(); }, [load]);

  return (
    <Layout>
      <GameScreen />
    </Layout>
  );
}
