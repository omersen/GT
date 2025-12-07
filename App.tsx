import React, { useState, useEffect, useRef } from 'react';
import { Users, Shuffle, Eye, RotateCcw, BrainCircuit, Smartphone, QrCode, Wifi, Link as LinkIcon, Play } from 'lucide-react';
import { Peer } from 'peerjs';
import { GamePhase, Pair, Choice, PAYOFF_MATRIX, Player, NetworkMessage } from './types';
import { Button } from './components/Button';
import { DecisionModal } from './components/DecisionModal';
import { StudentRemote } from './components/StudentRemote';
import { analyzeGameResults } from './services/geminiService';

const App: React.FC = () => {
  // --- Routing Logic ---
  const [hostIdParam, setHostIdParam] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('hostId');
    if (id) {
      setHostIdParam(id);
    }
  }, []);

  // If we are in "Remote Mode", render only the student view
  if (hostIdParam) {
    return <StudentRemote hostId={hostIdParam} />;
  }

  return <Dashboard />;
};

const Dashboard: React.FC = () => {
  const [phase, setPhase] = useState<GamePhase>(GamePhase.LOBBY);
  const [pairs, setPairs] = useState<Pair[]>([]);
  const [connectedPlayers, setConnectedPlayers] = useState<Player[]>([]);
  
  // PeerJS Host State
  const [hostId, setHostId] = useState<string>('');
  const peerRef = useRef<Peer | null>(null);
  const connectionsRef = useRef<Map<string, any>>(new Map());

  // Modals & AI
  const [activeModalPlayer, setActiveModalPlayer] = useState<{ id: string, pairIndex: number, playerKey: 'player1' | 'player2' } | null>(null);
  const [aiAnalysis, setAiAnalysis] = useState<string>('');
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);

  // --- Host Networking (PeerJS) ---
  useEffect(() => {
    // Initialize Peer (Host)
    const peer = new Peer();
    
    peer.on('open', (id) => {
      console.log('Host ID:', id);
      setHostId(id);
    });

    peer.on('connection', (conn) => {
      conn.on('data', (data: unknown) => {
        const msg = data as NetworkMessage;
        handleMessage(conn.peer, msg, conn);
      });

      conn.on('close', () => {
        handleDisconnect(conn.peer);
      });
      
      connectionsRef.current.set(conn.peer, conn);
    });

    peerRef.current = peer;

    return () => {
      peer.destroy();
    };
  }, []);

  // Broadcast Phase Changes
  useEffect(() => {
    broadcast({ type: 'GAME_STATE', payload: { phase } });
  }, [phase]);

  const broadcast = (msg: NetworkMessage) => {
    connectionsRef.current.forEach((conn) => {
      if (conn.open) {
        conn.send(msg);
      }
    });
  };

  const handleMessage = (peerId: string, msg: NetworkMessage, conn: any) => {
    if (msg.type === 'JOIN') {
      const name = msg.payload.name || `Student ${peerId.substr(0,4)}`;
      setConnectedPlayers(prev => {
        if (prev.find(p => p.id === peerId)) return prev;
        return [...prev, { id: peerId, name, choice: Choice.NONE, score: 0, connected: true }];
      });
      // Send welcome back
      if(conn.open) conn.send({ type: 'GAME_STATE', payload: { phase } });
    }
    else if (msg.type === 'VOTE') {
      handleRemoteVote(peerId, msg.payload.choice);
    }
  };

  const handleDisconnect = (peerId: string) => {
    setConnectedPlayers(prev => prev.map(p => p.id === peerId ? { ...p, connected: false } : p));
    connectionsRef.current.delete(peerId);
  };

  const handleRemoteVote = (playerId: string, choice: Choice) => {
    setPairs(prevPairs => {
      return prevPairs.map(pair => {
        if (pair.player1.id === playerId) {
          return { ...pair, player1: { ...pair.player1, choice } };
        }
        if (pair.player2.id === playerId) {
          return { ...pair, player2: { ...pair.player2, choice } };
        }
        return pair;
      });
    });
  };

  // --- Game Logic ---

  const handleStartGame = () => {
    // Filter only connected players or allow all? Let's use current list.
    const availablePlayers = [...connectedPlayers]; // Add check for .connected if strict
    
    // If odd number, add a bot or dummy? Let's just allow odd out or duplicate one.
    // For simplicity, if odd, we add a "Bot" player.
    if (availablePlayers.length % 2 !== 0) {
      availablePlayers.push({
        id: 'bot-' + Date.now(),
        name: 'Auto-Bot',
        choice: Choice.NONE,
        score: 0,
        connected: false
      });
    }

    // Fisher-Yates Shuffle
    for (let i = availablePlayers.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [availablePlayers[i], availablePlayers[j]] = [availablePlayers[j], availablePlayers[i]];
    }

    const newPairs: Pair[] = [];
    for (let i = 0; i < availablePlayers.length; i += 2) {
      // Reset choices
      const p1 = { ...availablePlayers[i], choice: Choice.NONE, score: 0 };
      const p2 = { ...availablePlayers[i+1], choice: Choice.NONE, score: 0 };
      
      newPairs.push({
        id: `P${Math.floor(i/2) + 1}`,
        player1: p1,
        player2: p2
      });
    }

    setPairs(newPairs);
    setPhase(GamePhase.DECISION);
    setAiAnalysis('');
  };

  const handleCardClick = (pairIndex: number, playerKey: 'player1' | 'player2') => {
    if (phase !== GamePhase.DECISION) return;
    const player = pairs[pairIndex][playerKey];
    // Open the manual decision modal (Teacher override / Hotseat mode)
    setActiveModalPlayer({ id: player.id, pairIndex, playerKey });
  };

  const handleDecision = (choice: Choice) => {
    if (!activeModalPlayer) return;
    const { pairIndex, playerKey } = activeModalPlayer;
    setPairs(prev => {
      const newPairs = [...prev];
      newPairs[pairIndex] = {
        ...newPairs[pairIndex],
        [playerKey]: {
          ...newPairs[pairIndex][playerKey],
          choice: choice
        }
      };
      return newPairs;
    });
    setActiveModalPlayer(null);
  };

  const calculateScores = () => {
    const scoredPairs = pairs.map(pair => {
      const p1 = pair.player1;
      const p2 = pair.player2;
      let s1 = 0; let s2 = 0;

      // Default to Defect if no choice made
      const c1 = p1.choice === Choice.NONE ? Choice.DEFECT : p1.choice;
      const c2 = p2.choice === Choice.NONE ? Choice.DEFECT : p2.choice;

      if (c1 === Choice.COOPERATE && c2 === Choice.COOPERATE) {
        s1 = PAYOFF_MATRIX.BOTH_COOPERATE; s2 = PAYOFF_MATRIX.BOTH_COOPERATE;
      } else if (c1 === Choice.DEFECT && c2 === Choice.DEFECT) {
        s1 = PAYOFF_MATRIX.BOTH_DEFECT; s2 = PAYOFF_MATRIX.BOTH_DEFECT;
      } else if (c1 === Choice.DEFECT && c2 === Choice.COOPERATE) {
        s1 = PAYOFF_MATRIX.TEMPTATION; s2 = PAYOFF_MATRIX.SUCKER;
      } else if (c1 === Choice.COOPERATE && c2 === Choice.DEFECT) {
        s1 = PAYOFF_MATRIX.SUCKER; s2 = PAYOFF_MATRIX.TEMPTATION;
      }

      return {
        ...pair,
        player1: { ...p1, choice: c1, score: s1 },
        player2: { ...p2, choice: c2, score: s2 }
      };
    });

    setPairs(scoredPairs);
    setPhase(GamePhase.REVEAL);
  };

  const runAnalysis = async () => {
    setIsAnalyzing(true);
    const result = await analyzeGameResults(pairs);
    setAiAnalysis(result);
    setIsAnalyzing(false);
  };

  const resetGame = () => {
    setPhase(GamePhase.LOBBY);
    setPairs([]);
    setAiAnalysis('');
    setConnectedPlayers([]);
    // Note: We keep connections open, just clear the game state
    // But for a true hard reset, we might want to clear connected players too
    // For this UX, let's keep them connected but move to LOBBY
    broadcast({ type: 'GAME_STATE', payload: { phase: GamePhase.LOBBY } });
  };

  // --- Render Helpers ---

  const renderCard = (pair: Pair, playerKey: 'player1' | 'player2', index: number) => {
    const player = pair[playerKey];
    const isRevealed = phase === GamePhase.REVEAL;
    const hasDecided = player.choice !== Choice.NONE;
    
    let bgColor = "bg-game-card";
    let borderColor = "border-slate-700";
    let icon = <span className="text-xl font-bold text-slate-400 truncate w-full text-center px-2">{player.name}</span>;

    if (isRevealed) {
      if (player.choice === Choice.COOPERATE) {
        bgColor = "bg-emerald-900/40";
        borderColor = "border-emerald-500";
        icon = (
            <div className="text-center">
                 <span className="block text-2xl font-bold text-emerald-400">COOPERATE</span>
                 <span className="text-sm text-emerald-200/60">+ {player.score} pts</span>
            </div>
        );
      } else {
        bgColor = "bg-red-900/40";
        borderColor = "border-red-500";
        icon = (
            <div className="text-center">
                <span className="block text-2xl font-bold text-red-400">DEFECT</span>
                <span className="text-sm text-red-200/60">+ {player.score} pts</span>
            </div>
        );
      }
    } else if (hasDecided) {
      borderColor = "border-blue-400 shadow-[0_0_15px_rgba(96,165,250,0.3)]";
      icon = (
        <div className="text-center">
           <span className="text-4xl font-bold text-blue-400 mb-1 block">✓</span>
           <span className="text-sm text-slate-400">{player.name}</span>
        </div>
      );
    }

    return (
      <div 
        onClick={() => handleCardClick(index, playerKey)}
        className={`relative h-48 w-full rounded-xl border-2 ${borderColor} ${bgColor} flex flex-col items-center justify-center transition-all duration-300 overflow-hidden cursor-pointer hover:scale-[1.02]`}
      >
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-white via-transparent to-transparent"></div>
        {icon}
        
        {/* Connection Indicator */}
        {!isRevealed && (
            <div className={`absolute top-2 right-2 w-2 h-2 rounded-full ${player.connected !== false ? 'bg-green-500' : 'bg-red-500'}`}></div>
        )}
      </div>
    );
  };

  const getJoinLink = () => {
     if (!hostId) return '';
     return `${window.location.origin}${window.location.pathname}?hostId=${hostId}`;
  };

  return (
    <div className="min-h-screen bg-game-dark text-white p-6 flex flex-col max-w-7xl mx-auto">
      
      {/* Header */}
      <header className="flex flex-col md:flex-row justify-between items-center mb-10 pb-6 border-b border-slate-800 gap-4">
        <div>
          <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-emerald-400 bg-clip-text text-transparent">
            Game Theory Lab
          </h1>
          <p className="text-slate-400">Prisoner's Dilemma Simulator</p>
        </div>
        <div className="flex gap-4">
           {phase !== GamePhase.LOBBY && (
             <Button variant="secondary" onClick={resetGame}><RotateCcw size={18} /> New Game</Button>
           )}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col items-center justify-start w-full">
        
        {/* Lobby Phase */}
        {phase === GamePhase.LOBBY && (
          <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-8 animate-in fade-in slide-in-from-bottom-4">
            
            {/* Join Info */}
            <div className="bg-slate-800/50 border border-slate-700 p-8 rounded-2xl flex flex-col items-center justify-center text-center">
              <h2 className="text-2xl font-bold mb-2">Join the Class</h2>
              <p className="text-slate-400 mb-6">Scan to join with your phone</p>
              
              {hostId ? (
                <div className="bg-white p-4 rounded-xl mb-6">
                  <img 
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(getJoinLink())}`} 
                    alt="Join QR" 
                    className="w-48 h-48"
                  />
                </div>
              ) : (
                <div className="w-48 h-48 bg-slate-700 animate-pulse rounded-xl mb-6 flex items-center justify-center text-slate-500">
                  Initializing...
                </div>
              )}

              <div className="flex gap-2 w-full max-w-xs">
                <input 
                  readOnly 
                  value={getJoinLink()} 
                  className="bg-slate-900 border border-slate-700 rounded-l px-3 py-2 text-xs text-slate-400 w-full truncate"
                />
                <button 
                  onClick={() => navigator.clipboard.writeText(getJoinLink())}
                  className="bg-slate-700 hover:bg-slate-600 px-3 py-2 rounded-r text-slate-300"
                >
                  <LinkIcon size={14} />
                </button>
              </div>
            </div>

            {/* Connected List */}
            <div className="bg-slate-800/50 border border-slate-700 p-8 rounded-2xl flex flex-col">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-bold flex items-center gap-2">
                  <Users className="text-blue-500" />
                  Players
                  <span className="bg-blue-500/20 text-blue-400 text-sm py-0.5 px-2 rounded-full">
                    {connectedPlayers.length}
                  </span>
                </h2>
              </div>
              
              <div className="flex-1 overflow-y-auto max-h-[300px] space-y-2 mb-6 pr-2">
                 {connectedPlayers.length === 0 ? (
                    <div className="text-center py-10 text-slate-500 border-2 border-dashed border-slate-700 rounded-xl">
                      Waiting for students...
                    </div>
                 ) : (
                   connectedPlayers.map(p => (
                     <div key={p.id} className="bg-slate-700/50 p-3 rounded-lg flex items-center justify-between animate-in fade-in">
                        <div className="flex items-center gap-3">
                           <div className="w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center font-bold text-sm">
                              {p.name.charAt(0).toUpperCase()}
                           </div>
                           <span className="font-semibold">{p.name}</span>
                        </div>
                        <span className="text-xs text-emerald-400 flex items-center gap-1">
                          <Wifi size={12} /> Connected
                        </span>
                     </div>
                   ))
                 )}
              </div>

              <Button 
                onClick={handleStartGame} 
                disabled={connectedPlayers.length < 2}
                className="w-full py-4 text-lg"
              >
                <Play className="w-5 h-5" /> Start Game
              </Button>
              {connectedPlayers.length < 2 && (
                <p className="text-center text-xs text-slate-500 mt-2">Need at least 2 players</p>
              )}
            </div>

          </div>
        )}

        {/* Game Board */}
        {(phase === GamePhase.DECISION || phase === GamePhase.REVEAL) && (
          <div className="w-full animate-in fade-in duration-500">
            
            {/* Control Bar */}
            <div className="sticky top-4 z-30 bg-game-dark/80 backdrop-blur-md p-4 rounded-xl border border-slate-800 mb-8 flex flex-col sm:flex-row justify-between items-center shadow-2xl gap-4">
              <div className="text-lg font-semibold text-slate-300">
                Phase: <span className="text-white ml-2">{phase === GamePhase.DECISION ? 'Voting in progress...' : 'Results'}</span>
              </div>
              
              <div className="flex gap-3">
                {phase === GamePhase.DECISION && (
                  <Button variant="primary" onClick={calculateScores}>
                    <Eye className="w-5 h-5" /> Reveal All
                  </Button>
                )}
                 {phase === GamePhase.REVEAL && (
                  <Button variant="primary" onClick={runAnalysis} disabled={isAnalyzing || aiAnalysis !== ''}>
                    <BrainCircuit className="w-5 h-5" /> {aiAnalysis ? 'Analysis Done' : 'AI Analysis'}
                  </Button>
                )}
              </div>
            </div>

            {/* AI Analysis Result */}
            {aiAnalysis && (
              <div className="mb-8 bg-slate-800/50 border border-indigo-500/30 p-6 rounded-xl animate-in slide-in-from-top-4">
                <h3 className="text-indigo-400 font-bold flex items-center gap-2 mb-2">
                  <BrainCircuit size={20} /> Professor Gemini says:
                </h3>
                <p className="text-slate-200 leading-relaxed whitespace-pre-wrap">{aiAnalysis}</p>
              </div>
            )}

            {/* Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pb-20">
              {pairs.map((pair, idx) => (
                <div key={pair.id} className="bg-slate-800/30 p-4 rounded-2xl border border-slate-700/50">
                  <div className="text-center mb-4 text-slate-500 text-sm font-bold uppercase tracking-widest">
                    Pair {idx + 1}
                  </div>
                  <div className="flex gap-4 items-center justify-between">
                    <div className="w-[45%]">{renderCard(pair, 'player1', idx)}</div>
                    <div className="text-slate-600 font-bold text-xl">VS</div>
                    <div className="w-[45%]">{renderCard(pair, 'player2', idx)}</div>
                  </div>
                </div>
              ))}
            </div>

          </div>
        )}
      </main>

      {/* Manual Decision Modal (Fallback) */}
      <DecisionModal 
        isOpen={!!activeModalPlayer}
        playerId={activeModalPlayer?.id ? 0 : null} // Using 0 as dummy, we just use the name really
        onClose={() => setActiveModalPlayer(null)}
        onDecide={handleDecision}
      />
    </div>
  );
};

export default App;