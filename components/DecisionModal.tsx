import React from 'react';
import { Choice } from '../types';
import { Shield, Swords } from 'lucide-react';

interface DecisionModalProps {
  isOpen: boolean;
  playerId: number | null;
  onClose: () => void;
  onDecide: (choice: Choice) => void;
}

export const DecisionModal: React.FC<DecisionModalProps> = ({ isOpen, playerId, onClose, onDecide }) => {
  if (!isOpen || playerId === null) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-slate-800 border border-slate-700 rounded-2xl p-8 max-w-lg w-full shadow-2xl transform transition-all scale-100">
        <h2 className="text-3xl font-bold text-center mb-2">Make Your Choice</h2>
        <p className="text-slate-400 text-center mb-8">Player #{playerId}, what is your strategy?</p>

        <div className="grid grid-cols-2 gap-6">
          <button
            onClick={() => onDecide(Choice.COOPERATE)}
            className="group relative flex flex-col items-center p-6 bg-slate-900 border-2 border-emerald-500/30 rounded-xl hover:bg-emerald-900/20 hover:border-emerald-500 transition-all duration-300"
          >
            <div className="h-16 w-16 bg-emerald-500/20 rounded-full flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
              <Shield className="w-8 h-8 text-emerald-400" />
            </div>
            <h3 className="text-xl font-bold text-emerald-400 mb-2">Cooperate</h3>
            <span className="text-xs text-slate-500 uppercase tracking-wider font-semibold">İş Birliği</span>
            <p className="text-sm text-slate-400 text-center mt-2">Risk minimal gain for mutual benefit.</p>
          </button>

          <button
            onClick={() => onDecide(Choice.DEFECT)}
            className="group relative flex flex-col items-center p-6 bg-slate-900 border-2 border-red-500/30 rounded-xl hover:bg-red-900/20 hover:border-red-500 transition-all duration-300"
          >
             <div className="h-16 w-16 bg-red-500/20 rounded-full flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
              <Swords className="w-8 h-8 text-red-400" />
            </div>
            <h3 className="text-xl font-bold text-red-400 mb-2">Defect</h3>
             <span className="text-xs text-slate-500 uppercase tracking-wider font-semibold">İhanet</span>
            <p className="text-sm text-slate-400 text-center mt-2">Betray for maximum personal gain.</p>
          </button>
        </div>

        <button 
          onClick={onClose}
          className="mt-8 w-full py-3 text-slate-400 hover:text-white transition-colors text-sm"
        >
          Cancel
        </button>
      </div>
    </div>
  );
};