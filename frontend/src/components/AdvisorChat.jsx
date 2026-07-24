import { useState, useRef, useEffect } from 'react';
import { Send, Bot, User, Loader, Sparkles, X, MessageSquare } from 'lucide-react';

const SUGGESTIONS = [
  'What should I do today?',
  'Which campaign should I stop?',
  'Which campaign should I fix?',
];

const AdvisorChat = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([
    { id: 1, type: 'bot', text: "I'm your AI Marketing Advisor. Ask me which campaign to stop, fix, or invest in -- I'll answer with a decision, why, and what to do next." }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);
  const idCounter = useRef(1);
  const nextId = () => ++idCounter.current;

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (isOpen) scrollToBottom();
  }, [messages, isOpen]);

  const sendMessage = async (text) => {
    if (!text.trim()) return;
    const userMsg = { id: nextId(), type: 'user', text };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      const response = await fetch('http://localhost:8000/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text }),
      });
      const data = await response.json();

      setMessages(prev => [...prev, {
        id: nextId(),
        type: 'bot',
        text: data.response
      }]);
    } catch {
      setMessages(prev => [...prev, {
        id: nextId(),
        type: 'bot',
        text: 'Sorry, I am having trouble connecting to the backend. Ensure the server is running.'
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSend = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  return (
    <>
      {/* Floating Button */}
      <button
        onClick={() => setIsOpen(true)}
        style={{
          position: 'fixed',
          bottom: '2rem',
          right: '2rem',
          width: '60px',
          height: '60px',
          borderRadius: '50%',
          background: 'linear-gradient(135deg, #4F46E5, #6366F1)',
          color: 'white',
          border: 'none',
          boxShadow: '0 8px 25px rgba(79, 70, 229, 0.5)',
          cursor: 'pointer',
          display: isOpen ? 'none' : 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          transition: 'transform 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)'
        }}
        onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.1)'}
        onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
      >
        <MessageSquare size={28} />
      </button>

      {/* Chat Window */}
      <div style={{
        position: 'fixed',
        bottom: '2rem',
        right: '2rem',
        width: '380px',
        height: '600px',
        maxHeight: '80vh',
        backgroundColor: 'rgba(15, 23, 42, 0.97)',
        backdropFilter: 'blur(16px)',
        borderRadius: '1.25rem',
        border: '1px solid var(--border-color)',
        boxShadow: 'var(--shadow-lg)',
        display: isOpen ? 'flex' : 'none',
        flexDirection: 'column',
        zIndex: 1000,
        overflow: 'hidden',
        animation: 'slideInUp 0.3s ease forwards'
      }}>
        {/* Header */}
        <div style={{
          padding: '1.25rem',
          borderBottom: '1px solid var(--border-color)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'linear-gradient(to right, rgba(79, 70, 229, 0.18), transparent)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{
              backgroundColor: 'rgba(79, 70, 229, 0.2)',
              padding: '0.5rem',
              borderRadius: '50%',
              boxShadow: '0 0 10px var(--accent-glow)'
            }}>
              <Sparkles size={20} color="#6366F1" />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text-primary)' }}>AI Marketing Advisor</h2>
              <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--success)' }}>Online</p>
            </div>
          </div>
          <button
            onClick={() => setIsOpen(false)}
            style={{
              background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer',
              padding: '0.25rem'
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Messages Area */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          padding: '1.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem'
        }}>
          {messages.map((msg) => (
            <div key={msg.id} style={{
              display: 'flex',
              gap: '0.75rem',
              alignItems: 'flex-start',
              flexDirection: msg.type === 'user' ? 'row-reverse' : 'row'
            }}>
              <div style={{
                width: '32px', height: '32px', borderRadius: '50%',
                backgroundColor: msg.type === 'user' ? 'rgba(255,255,255,0.1)' : 'rgba(79, 70, 229, 0.2)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
              }}>
                {msg.type === 'user' ? <User size={16} /> : <Bot size={16} color="#6366F1" />}
              </div>

              <div style={{
                maxWidth: '80%',
                padding: '0.85rem',
                borderRadius: '1rem',
                backgroundColor: msg.type === 'user' ? 'var(--accent-color)' : 'rgba(30, 41, 59, 0.85)',
                color: 'var(--text-primary)',
                border: msg.type === 'bot' ? '1px solid var(--border-color)' : 'none',
                boxShadow: msg.type === 'user' ? '0 4px 15px rgba(79, 70, 229, 0.3)' : 'none',
                lineHeight: 1.5,
                fontSize: '0.88rem',
                whiteSpace: 'pre-wrap',
                borderTopRightRadius: msg.type === 'user' ? '0' : '1rem',
                borderTopLeftRadius: msg.type === 'bot' ? '0' : '1rem'
              }}>
                {msg.text.split('**').map((part, i) => i % 2 === 1 ? <strong key={i} style={{ color: msg.type === 'user' ? '#fff' : '#818CF8' }}>{part}</strong> : part)}
              </div>
            </div>
          ))}
          {isLoading && (
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
              <div style={{
                width: '32px', height: '32px', borderRadius: '50%',
                backgroundColor: 'rgba(79, 70, 229, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                <Bot size={16} color="#6366F1" />
              </div>
              <div style={{
                padding: '0.85rem', borderRadius: '1rem', backgroundColor: 'rgba(30, 41, 59, 0.8)', color: 'var(--text-secondary)', fontSize: '0.9rem'
              }}>
                <Loader className="spinner" size={14} style={{ display: 'inline-block', marginRight: '5px' }} /> Analyzing...
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Quick suggestions */}
        {messages.length <= 1 && (
          <div style={{ padding: '0 1.25rem 0.75rem', display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => sendMessage(s)}
                style={{
                  padding: '0.4rem 0.7rem',
                  borderRadius: '999px',
                  border: '1px solid var(--border-color)',
                  backgroundColor: 'rgba(255,255,255,0.03)',
                  color: 'var(--text-secondary)',
                  fontSize: '0.75rem',
                  cursor: 'pointer',
                }}
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {/* Input Area */}
        <div style={{
          padding: '1rem',
          borderTop: '1px solid var(--border-color)',
          backgroundColor: 'rgba(15, 23, 42, 0.95)'
        }}>
          <form onSubmit={handleSend} style={{ display: 'flex', gap: '0.5rem' }}>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Advisor..."
              style={{
                flex: 1,
                padding: '0.75rem 1rem',
                borderRadius: '0.75rem',
                border: '1px solid var(--border-color)',
                backgroundColor: 'rgba(255,255,255,0.03)',
                color: 'var(--text-primary)',
                fontSize: '0.9rem',
                outline: 'none',
                transition: 'border-color 0.2s ease'
              }}
              onFocus={(e) => e.target.style.borderColor = 'var(--accent-color)'}
              onBlur={(e) => e.target.style.borderColor = 'var(--border-color)'}
            />
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              style={{
                padding: '0 1rem',
                borderRadius: '0.75rem',
                border: 'none',
                background: 'linear-gradient(135deg, #4F46E5, #4338CA)',
                color: 'white',
                cursor: (!input.trim() || isLoading) ? 'not-allowed' : 'pointer',
                opacity: (!input.trim() || isLoading) ? 0.6 : 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Send size={18} />
            </button>
          </form>
        </div>
      </div>

      <style>{`
        .spinner { animation: spin 1s linear infinite; }
        @keyframes spin { 100% { transform: rotate(360deg); } }
        @keyframes slideInUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>
    </>
  );
};

export default AdvisorChat;
