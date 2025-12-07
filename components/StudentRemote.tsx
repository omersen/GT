import React, { useState, useEffect, useRef } from 'react';
import { Peer } from 'peerjs';
import { Choice, GamePhase, NetworkMessage } from '../types';
import { Shield, Swords, Wifi, CheckCircle2, User, AlertCircle, Loader2 } from 'lucide-react';
import { Button } from './Button';

interface StudentRemoteProps {
  hostId: string;
}

export const StudentRemote: React.FC<StudentRemoteProps> = ({ hostId }) => {
  const [status, setStatus] = useState<'CONNECTING' | 'ENTER_NAME' | 'WAITING' | 'VOTING' | 'DONE' | 'ERROR'>('CONNECTING');
  const [name, setName] = useState('');
  const [myChoice, setMyChoice] = useState<Choice>(Choice.NONE);
  const [errorMsg, setErrorMsg] = useState('');
  
  const peerRef = useRef<Peer | null>(null);
  const connRef = useRef<any>(null);

  useEffect(() => {
    // Init Peer (Client)
    const peer = new Peer();
    peerRef.current = peer;

    peer.on('open', () => {
      connectToHost(peer, hostId);
    });

    peer.on('error', (err) => {
      console.error(err);
      setStatus('ERROR');
      setErrorMsg('Connection failed. Please refresh.');
    });

    return () => {
      peer.destroy();
    };
  }, [hostId]);

  const connectToHost = (peer: Peer, hostId: string) => {
    const conn = peer.connect(hostId);
    connRef.current = conn;

    conn.on('open', () => {
      setStatus('ENTER_NAME');
    });

    conn.on('data', (data: unknown) => {
      const msg = data as NetworkMessage;
      if (msg.type === 'GAME_STATE') {
        const phase = msg.payload.phase;
        if (phase === GamePhase.LOBBY) {
           // We are joined, just waiting
           setStatus(current => current === 'DONE' ? 'WAITING' : current);
        } else if (phase === GamePhase.DECISION) {
           setStatus('VOTING');
           setMyChoice(Choice.NONE);
        } else if (phase === GamePhase.REVEAL) {
           setStatus('DONE');
        }
      }
    });

    conn.on('close', () => {
       setStatus('ERROR');
       setErrorMsg('Host disconnected.');
    });
  };

  const handleJoin = () => {
    if (!name.trim()) return;
    connRef.current.send({ type: 'JOIN', payload: { name } });
    setStatus('WAITING');
  };

  const sendVote = (choice: Choice) => {
    connRef.current.send({ type: 'VOTE', payload: { choice } });
    setMyChoice(choice);
    setStatus('DONE');
  };

  // --- UI Renders ---

  if (status === 'ERROR') {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
        <AlertCircle className="w-16 h-16 text-red-500 mb-4" />
        <h1 className="text-xl font-bold mb-2">Error</h1>
        <p className="text-slate-400">{errorMsg}</p>
        <Button className="mt-6" onClick={() => window.location.reload()}>Retry</Button>
      </div>
    );
  }

  if (status === 'CONNECTING') {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
        <Loader2 className="w-12 h-12 text-blue-500 animate-spin mb-4" />
        <p className="text-slate-400">Connecting to Room...</p>
      </div>
    );
  }

  if (status === 'ENTER_NAME') {
    return (
       <div className="min-h-screen bg-slate-950 text-white p-6 flex flex-col justify-center max-w-md mx-auto">
          <div className="text-center mb-8">
             <User className="w-16 h-16 text-blue-500 mx-auto mb-4" />
             <h1 className="text-2xl font-bold">Who are you?</h1>
             <p className="text-slate-400">Enter your name to join the class.</p>
          </div>
          <input 
            type="text" 
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your Name"
            className="w-full bg-slate-800 border border-slate-700 rounded-xl p-4 text-lg text-white mb-6 focus:border-blue-500 outline-none"
            autoFocus
          />
          <Button onClick={handleJoin} disabled={!name.trim()} className="w-full py-4 text-lg">
            Join Game
          </Button>
       </div>
    );
  }

  if (status === 'WAITING') {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-6 text-center">
        <Wifi className="w-16 h-16 text-slate-600 mb-6 animate-pulse" />
        <h1 className="text-2xl font-bold mb-2">You are in!</h1>
        <p className="text-slate-400">Waiting for the teacher to start...</p>
        <div className="mt-8 px-4 py-2 bg-slate-800 rounded-lg text-sm font-mono text-emerald-400 border border-emerald-500/30">
          Connected as {name}
        </div>
      </div>
    );
  }

  if (status === 'DONE') {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="w-20 h-20 bg-green-500/20 rounded-full flex items-center justify-center mb-6">
            <CheckCircle2 className="w-10 h-10 text-green-500" />
        </div>
        <h1 className="text-3xl font-bold mb-4">Choice Recorded</h1>
        <p className="text-slate-400 mb-8">Watch the big screen for results.</p>
        
        {myChoice !== Choice.NONE && (
          <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 w-full max-w-sm">
            <p className="text-sm text-slate-500 uppercase tracking-widest mb-2">You Chose</p>
            <div className={`text-2xl font-bold ${myChoice === Choice.COOPERATE ? 'text-emerald-400' : 'text-red-400'}`}>
              {myChoice === Choice.COOPERATE ? 'COOPERATE' : 'DEFECT'}
            </div>
          </div>
        )}
      </div>
    );
  }

  // VOTING State
  return (
    <div className="min-h-screen bg-slate-950 text-white p-6 flex flex-col">
      <header className="mb-8 pt-4">
        <h1 className="text-sm text-slate-400 uppercase tracking-wider font-bold">Round Active</h1>
        <h2 className="text-3xl font-bold text-white mt-1">Make Choice</h2>
      </header>

      <main className="flex-1 flex flex-col gap-4 justify-center max-w-md mx-auto w-full">
        <button
          onClick={() => sendVote(Choice.COOPERATE)}
          className="group relative flex-1 min-h-[160px] bg-slate-900 border-2 border-emerald-500/30 rounded-2xl hover:bg-emerald-950 hover:border-emerald-500 transition-all active:scale-95 flex flex-col items-center justify-center p-6"
        >
          <Shield className="w-10 h-10 text-emerald-400 mb-3" />
          <h3 className="text-2xl font-bold text-emerald-400">Cooperate</h3>
          <span className="text-xs text-emerald-600/70 font-bold uppercase tracking-widest mt-1">İş Birliği</span>
        </button>

        <button
          onClick={() => sendVote(Choice.DEFECT)}
          className="group relative flex-1 min-h-[160px] bg-slate-900 border-2 border-red-500/30 rounded-2xl hover:bg-red-950 hover:border-red-500 transition-all active:scale-95 flex flex-col items-center justify-center p-6"
        >
          <Swords className="w-10 h-10 text-red-400 mb-3" />
          <h3 className="text-2xl font-bold text-red-400">Defect</h3>
          <span className="text-xs text-red-600/70 font-bold uppercase tracking-widest mt-1">İhanet</span>
        </button>
      </main>
    </div>
  );
};