import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { io } from 'socket.io-client';
import { AuctionPage } from './AuctionPage.tsx';
//import { EmailGate } from '../components/EmailGate';
import { MIN_INCREMENT } from './data';
import type { AccountNav, AuctionState, Bid, WinnerData } from './types';
import type { ProfileUser } from '../profile/api';
import { formatEuro } from './utils';
import { RegisterForm } from '../components/RegisterForm';
import { LoginForm } from '../components/LoginForm';
import { ForgotPassword } from '../components/ForgotPassword';   
import { ResetPassword } from '../components/ResetPassword';
import { Button } from '../components/ui/button';
import { API_URL } from '../lib/api';
import { useSearchParams } from 'react-router-dom';


// Register event listeners before connecting so the initial state is not missed.
const socket = io(API_URL, { autoConnect: false });
const INITIAL_NOW = Date.now();

//Props for the AuctionApp component
interface AuctionAppProps {
  // Which live auction to join. Defaults to the Sprint 0 prototype auction.
  auctionId?: string;
  // Extra content rendered below the auction page (used by the catalogue item page).
  children?: ReactNode;
  // Renders a page without a live auction (home and club pages), with the account actions for the navigation bar.
  renderPage?: (account: AccountNav) => ReactNode;
}

function AuctionApp({ auctionId = 'demo', children, renderPage }: AuctionAppProps) {
  const isLive = !renderPage;

  const [auction, setAuction] = useState<AuctionState | null>(null);
  const [bidAmount, setBidAmount] = useState('');
  const [winnerData, setWinnerData] = useState<WinnerData | null>(null);
  const [now, setNow] = useState(INITIAL_NOW);
  const [activeImage, setActiveImage] = useState(0);
  const [localBids, setLocalBids] = useState<Bid[]>([]);
  const [error, setError] = useState('');
  const [resetError, setResetError] = useState('');
  const [isResetting, setIsResetting] = useState(false);
  const lastBidRef = useRef<number | null>(null);
  const [paymentUrl, setPaymentUrl] = useState('');
  //const [] = useState('');
  const [email, setEmail] = useState(() => localStorage.getItem('bidderEmail') ?? '');
  const [username, setUsername] = useState(() => localStorage.getItem('bidderUsername') ?? '');
  const [country, setCountry] = useState(() => localStorage.getItem('bidderCountry') ?? '');
  const [token, setToken] = useState(() => localStorage.getItem('bidderToken') ?? '');
  const [role, setRole] = useState(() => localStorage.getItem('bidderRole') ?? '');
  const [clubStatus, setClubStatus] = useState(() => localStorage.getItem('bidderClubStatus') ?? '');

  //Register
  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [registerEmail, setRegisterEmail] = useState('');
  const [registerUsername, setRegisterUsername] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [registerCountry, setRegisterCountry] = useState('');
  const [registerAccountType, setRegisterAccountType] = useState<'BUYER' | 'CLUB'>('BUYER');
  const [registerClubName, setRegisterClubName] = useState('');
  const [registerClubSlug, setRegisterClubSlug] = useState('');
  const [registerLoading, setRegisterLoading] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [registerSuccessMessage, setRegisterSuccessMessage] = useState<string | null>(null);

  //Login
  const [showLoginForm, setShowLoginForm] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  //Login vs Register
  const [showAuthChoice, setShowAuthChoice] = useState(false);
  const [authView, setAuthView] = useState<'register' | 'login' | null>(null);

  //Forgot password
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const resetTokenParam = searchParams.get('token');

  useEffect(() => {
    setAuction(null);
    setWinnerData(null);
    setPaymentUrl('');
    setLocalBids([]);
    setBidAmount('');
    setError('');
    setResetError('');
    setActiveImage(0);
    lastBidRef.current = null;
  }, [auctionId]);

  useEffect(() => {

    if (!isLive) return;

    socket.on('auction_state', (state: AuctionState) => {
      setAuction(state);

      if (!state.bids && lastBidRef.current !== null && state.currentBid > lastBidRef.current && state.highestBidder) {
        setLocalBids((previous) =>
          [{ bidder: state.highestBidder as string, amount: state.currentBid, timestamp: Date.now() }, ...previous].slice(
            0,
            50
          )
        );
      }
      lastBidRef.current = state.currentBid;
    });

    socket.on('auction_end', (data: WinnerData) => {
      setWinnerData(data);
      setAuction((previous) => (previous ? { ...previous, isActive: false } : null));
    });
    socket.on('auction_reset', () => {
      setWinnerData(null);
      setPaymentUrl('');
      setLocalBids([]);
      setBidAmount('');
      setError('');
      lastBidRef.current = 50;
    });
    socket.on('payment_link', (url: string) => setPaymentUrl(url));
    socket.on('bid_error', (message: string) => setError(message));

    const requestState = () => socket.emit('get_auction_state');
    const onConnect = () => {
      requestState();
    };
    const onError = (socketError: Error) => console.error('Socket connection error:', socketError.message);
    socket.on('connect', onConnect);
    socket.on('connect_error', onError);

    if (email || token) {
      socket.auth = { token, email, username, auctionId };
    } else {
      socket.auth = { auctionId };
    }

    if (socket.connected) onConnect();
    else socket.connect();

    return () => {
      socket.off('auction_state');
      socket.off('auction_end');
      socket.off('auction_reset');
      socket.off('bid_error');
      socket.off('connect', onConnect);
      socket.off('connect_error', onError);
      socket.off('payment_link');
      // Disconnect so the next connection authenticates with the current auctionId.
      socket.disconnect();
    };
  }, [email, username, token, auctionId, isLive]);

  // The clock ticks while the auction is open, and while it counts down to opening
  const clockRunning = Boolean(auction?.isActive || auction?.status === 'scheduled');
  useEffect(() => {
    if (!clockRunning) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [clockRunning]);

  const handleBid = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if(!email){ // If email is not set, show the register form
      setShowAuthChoice(true);
      return;
    }

    if (role && role !== 'BUYER') {
      setError('Only buyer accounts can place bids.');
      return;
    }

    if (!auction) return;
    if (auction.status === 'scheduled') {
      setError('This auction has not opened yet.');
      return;
    }
    if (auction.status === 'cancelled') {
      setError('This auction was cancelled.');
      return;
    }
    if (!auction.isActive || Date.now() >= auction.endTime) {
      setError('The auction has ended.');
      return;
    }

    const amount = Number(bidAmount);
    const minRequired = auction.bidCount === 0 ? auction.currentBid : auction.currentBid + MIN_INCREMENT;
    if (amount >= minRequired) {
      socket.emit('place_bid', amount);
      setBidAmount('');
      setError('');
    } else {
      setError(`Your bid must be at least ${formatEuro(minRequired)}`);
    }
  };

  // Register form submission handler
  const handleRegisterSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const valueUsername = registerUsername.trim();
    const value = registerEmail.trim();
    if (!valueUsername ||!value || !registerPassword) return;

    if (registerAccountType === 'CLUB' && (!registerClubName.trim() || !registerClubSlug.trim())) {
      setRegisterError('Club name and slug are required for club accounts.');
      return;
    }

    setRegisterLoading(true);
    setRegisterError(null);
    setRegisterSuccessMessage(null);

    try {
      const backendUrl = API_URL;
      const response = await fetch(`${backendUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          username: valueUsername, 
          email: value, 
          password: registerPassword, 
          country: registerCountry, 
          accountType: registerAccountType,
          clubName: registerAccountType === 'CLUB' ? registerClubName.trim() : undefined,
          clubSlug: registerAccountType === 'CLUB' ? registerClubSlug.trim() : undefined, 
        }),
      });

      const data = (await response.json()) as { error?: string; token?: string, user?: { role?: string; club?: { name?: string; slug?: string; status?: string } } };

      if (!response.ok) {
        throw new Error(data.error || 'Error registering user. Please try again.');
      }

      setRegisterSuccessMessage('Account created successfully! You can now place bids.');

      setTimeout(() => {
        if (data.token) {
          localStorage.setItem('bidderToken', data.token);
          setToken(data.token);
        }
        const assignedRole = data.user?.role || registerAccountType;
        localStorage.setItem('bidderRole', assignedRole);
        setRole(assignedRole);
        localStorage.setItem('bidderUsername', valueUsername);
        localStorage.setItem('bidderEmail', value);
        localStorage.setItem('bidderCountry', registerCountry);
        if (registerAccountType === 'CLUB') {
          localStorage.setItem('bidderClubName', data.user?.club?.name || registerClubName.trim());
          localStorage.setItem('bidderClubSlug', data.user?.club?.slug || registerClubSlug.trim());
          const status = data.user?.club?.status || 'pending';
          localStorage.setItem('bidderClubStatus', status);
          setClubStatus(status);
        }
        setUsername(valueUsername);
        setCountry(registerCountry);
        setEmail(value);
        setShowRegisterForm(false);
        setAuthView(null);
        setRegisterSuccessMessage(null);
        setRegisterPassword('');
        setRegisterEmail('');
        setRegisterClubName('');
        setRegisterClubSlug('');
        setRegisterAccountType('BUYER');
      }, 1200);

    } catch (err: any) {
      setRegisterError(err.message);
    } finally {
      setRegisterLoading(false);
    }
  };

  //Login form submission handler
  const handleLoginSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const valueEmail = loginEmail.trim();
    if (!valueEmail || !loginPassword) return;

    setLoginLoading(true);
    setLoginError(null);

    try {
      const backendUrl = API_URL;
      const response = await fetch(`${backendUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: valueEmail, password: loginPassword }),
      });

      const data = (await response.json()) as { error?: string; token?: string; user?: { username: string; email: string, country?: string, role?: string; club?: { name?: string; slug?: string; status?: string } } };
      if (!response.ok) throw new Error(data.error || 'Error logging in. Please try again.');

      if (data.token) {
        localStorage.setItem('bidderToken', data.token);
        setToken(data.token);
      }


      const loggedUsername = data.user?.username || '';
      localStorage.setItem('bidderEmail', data.user?.email || valueEmail);
      if (loggedUsername) {
        localStorage.setItem('bidderUsername', loggedUsername);
        setUsername(loggedUsername);
      }
      
      const loggedCountry = data.user?.country || '';
      if (loggedCountry) {
        localStorage.setItem('bidderCountry', loggedCountry);
        setCountry(loggedCountry);
      }

      const loggedRole = data.user?.role || '';
      if (loggedRole) {
        localStorage.setItem('bidderRole', loggedRole);
        setRole(loggedRole);
      }

      if (data.user?.club) {
        if (data.user.club.name) localStorage.setItem('bidderClubName', data.user.club.name);
        if (data.user.club.slug) localStorage.setItem('bidderClubSlug', data.user.club.slug);
        if (data.user.club.status) {
          localStorage.setItem('bidderClubStatus', data.user.club.status);
          setClubStatus(data.user.club.status);
        }
      }
      
      setEmail(data.user?.email || valueEmail);
      setShowLoginForm(false);
      setAuthView(null);
      setLoginPassword('');
    } catch (err: any) {
      setLoginError(err.message);
    } finally {
      setLoginLoading(false);
    }
  };

  const handleReset = async () => {
    setIsResetting(true);
    setResetError('');
    try {
      const backendUrl = API_URL;
      const response = await fetch(`${backendUrl}/api/auction/reset?auctionId=${encodeURIComponent(auctionId)}`, { method: 'POST' },);
      if (!response.ok) throw new Error(`Reset failed with status ${response.status}`);
    } catch {
      setResetError('Reset failed. Please try again.');
    } finally {
      setIsResetting(false);
    }
  };

  // Logout handler
  const handleLogout =  async () => {
    try {
      const backendUrl = API_URL;
      const response = await fetch(`${backendUrl}/api/auth/logout`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }); // Call the logout endpoint
      if (!response.ok) throw new Error(`Logout failed with status ${response.status}`);
    } catch (err: any) {
      console.error('Error logging out:', err.message);
    } finally {
      // Clear user data and local storage on logout
      setEmail('');
      setUsername('');
      localStorage.removeItem('bidderEmail');
      localStorage.removeItem('bidderUsername');
      localStorage.removeItem('bidderCountry');
      localStorage.removeItem('bidderToken');
      localStorage.removeItem('bidderClubName');
      localStorage.removeItem('bidderClubSlug');
      localStorage.removeItem('bidderClubStatus');
      localStorage.removeItem('bidderRole');
      setCountry('');
      setToken('');
      setRole('');
      setClubStatus('');
      setShowAuthChoice(true);
    }
  };

  const handleProfileSaved = (user: ProfileUser) => {
    if (user.email !== email) {
      void handleLogout();
      return;
    }
    localStorage.setItem('bidderUsername', user.username);
    localStorage.setItem('bidderCountry', user.country);
    setUsername(user.username);
    setCountry(user.country);
  };

    // Account actions for the navigation bar (also used by the catalogue pages)
  const account: AccountNav = {
    isLoggedIn: Boolean(email),
    email,
    username,
    country,
    token,
    role,
    clubStatus,
    onProfileSaved: handleProfileSaved,
    onLogout: handleLogout,
    onSignUpClick: () => {
      setRegisterUsername('');
      setRegisterEmail('');
      setRegisterPassword('');
      setRegisterCountry('');
      setRegisterAccountType('BUYER');
      setRegisterClubName('');
      setRegisterClubSlug('');
      setRegisterError(null);
      setRegisterSuccessMessage(null);
      setAuthView('register');
    },
    onLoginClick: () => {
      setLoginEmail('');
      setLoginPassword('');
      setLoginError(null);
      setAuthView('login');
    },
  };

  //Reset Passowrd
  // Reset Password
  if (resetTokenParam) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-chalk px-4 py-12">
        <div className="w-full max-w-md">
          <ResetPassword
            token={resetTokenParam}
            onSuccessfulReset={() => {
              setSearchParams({}, { replace: true });
              setAuthView(null);
              setShowLoginForm(true);
            }}
            onBackToLogin={() => {
              setSearchParams({}, { replace: true });
              setAuthView(null);
              setShowLoginForm(true);
            }}
          />
        </div>
      </div>
    );
  }

  //Login vs Register choice 
  if (showAuthChoice) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-chalk px-4 py-12">
        <div className="w-full max-w-md space-y-5 rounded-[22px] border-2 border-ink-strong bg-card p-8 text-center max-mobile:p-5">
          <h3 className="text-2xl font-black text-ink-strong uppercase">Authentication needed</h3>
          <p className="text-base font-semibold text-slate-strong">
            To place a bid, you need to have an account and log in.
          </p>

          <div className="flex flex-col gap-3 pt-2">
            <Button
              type="button"
              variant="solid"
              size="form"
              className="w-full"
              onClick={() => {
                setShowAuthChoice(false);
                setShowLoginForm(true);
              }}
            >
              LOGIN
            </Button>

            <Button
              type="button"
              variant="outline"
              size="form"
              className="w-full border-2 border-ink-strong bg-card font-bold text-ink-strong uppercase hover:bg-surface"
              onClick={() => {
                setShowAuthChoice(false);
                setShowRegisterForm(true);
              }}
            >
              CREATE ACCOUNT
            </Button>
          </div>

          <button
            type="button"
            onClick={() => setShowAuthChoice(false)}
            className="inline-block cursor-pointer pt-2 text-sm font-bold text-ink-soft hover:underline"
          >
            ← Back to auction
          </button>
        </div>
      </div>
    );
  }

  //Register form
  if (showRegisterForm || authView === 'register') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-chalk px-4 py-12">
        <div className="w-full max-w-md">
          <RegisterForm
            username={registerUsername}
            email={registerEmail}
            password={registerPassword}
            country={registerCountry}
            accountType={registerAccountType}
            clubName={registerClubName}
            clubSlug={registerClubSlug}
            onUsernameChange={setRegisterUsername}
            onEmailChange={setRegisterEmail}
            onPasswordChange={setRegisterPassword}
            onCountryChange={setRegisterCountry}
            onAccountTypeChange={setRegisterAccountType}
            onClubNameChange={setRegisterClubName}
            onClubSlugChange={setRegisterClubSlug}
            onSubmit={handleRegisterSubmit}
            loading={registerLoading}
            error={registerError}
            successMessage={registerSuccessMessage}
          />

          <div className="text-center mt-4">
            <button
              type="button"
              onClick={() => {
                setShowRegisterForm(false);
                setAuthView(null);
              }}
              className="cursor-pointer text-sm font-bold text-ink-soft hover:underline"
            >
              ← Back to auction
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Login form
  if (showLoginForm || authView === 'login') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-chalk px-4 py-12">
        <div className="w-full max-w-md">
          <LoginForm
            email={loginEmail}
            password={loginPassword}
            onEmailChange={setLoginEmail}
            onPasswordChange={setLoginPassword}
            onSubmit={handleLoginSubmit}
            loading={loginLoading}
            error={loginError}
            onSwitchToRegister={() => {
              setShowLoginForm(false);
              setAuthView('register');
            }}
            onBackToAuction={() => {
              setShowLoginForm(false);
              setAuthView(null);
            }}
            onSwitchToForgotPassword={() => {
              setShowLoginForm(false);
              setAuthView(null);
              setShowForgotPassword(true);
            }}
          />
        </div>
      </div>
    );
  }

  //Forgot Password 
  if (showForgotPassword) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-chalk px-4 py-12">
        <div className="w-full max-w-md">
          <ForgotPassword
            onBackToLogin={() => {
              setShowForgotPassword(false);
              setShowLoginForm(true);
            }}
          />
        </div>
      </div>
    );
  }

  // Pages without a live auction (home and club pages), rendered with the same account actions
  if (renderPage) return <>{renderPage(account)}</>;

  if (!auction) return <div className="p-8">Connecting to live bid…</div>;

  return (
    <>
      <AuctionPage
        auction={auction}
        bids={auction.bids ?? localBids}
        bidAmount={bidAmount}
        onBidAmountChange={setBidAmount}
        onBid={handleBid}
        error={error}
        winnerData={winnerData}
        paymentUrl={paymentUrl}
        myId={email ? username : ''}
        activeImage={activeImage}
        onImageChange={setActiveImage}
        now={now}
        onChangeEmail={() => {setEmail(''); setUsername(''); setCountry(''); setToken(''); setRole(''); localStorage.removeItem('bidderEmail'); localStorage.removeItem('bidderUsername'); localStorage.removeItem('bidderCountry'); localStorage.removeItem('bidderToken'); localStorage.removeItem('bidderRole'); localStorage.removeItem('bidderClubName'); localStorage.removeItem('bidderClubSlug'); localStorage.removeItem('bidderClubStatus'); setClubStatus(''); setShowAuthChoice(true);}}
        onReset={handleReset}
        isResetting={isResetting}
        resetError={resetError}
        onSignUpClick={account.onSignUpClick}
        onLoginClick={account.onLoginClick}
        isLoggedIn={account.isLoggedIn}
        onLogout={account.onLogout}
      />
      {children}
    </>
  );
  }

  export default AuctionApp;