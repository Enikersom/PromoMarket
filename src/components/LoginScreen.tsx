import React, { useState, useEffect } from 'react';
import { UserProfile, SupermarketDetails } from '../types';
import {
  findSupermarketMatch,
  saveRememberedStore,
  getRememberedStoreId,
  getRememberedStoreDetails,
  clearRememberedStore
} from '../utils/supermarket';
import { Store, User, ArrowRight, CheckCircle2, Lock, Mail, Phone, FileText, MapPin, Building2, AlertCircle, Sparkles, X, Clock, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { getStoreOperatingStatus } from '../utils/storeHours';
import { 
  auth, 
  googleProvider, 
  signInWithPopup, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword,
  getUserFromFirestore,
  getUserByEmailFromFirestore,
  findUserOrSupermarketInFirestore,
  saveUserToFirestore,
  saveClientDetailsToFirestore,
  saveSupermarketDetailsToFirestore,
  getAdminPasswordFromFirestore,
  getTenantsFromFirestore,
  loginWithFirebaseAuth,
  registerWithFirebaseAuth,
  loginWithGoogleAuth
} from '../lib/firebase';

interface LoginScreenProps {
  onLogin: (user: UserProfile) => void;
  storeParam?: string;
  cachedStore?: SupermarketDetails | null;
  supermarkets?: SupermarketDetails[];
  onClearStoreParam?: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ 
  onLogin, 
  storeParam, 
  cachedStore,
  supermarkets = [],
  onClearStoreParam 
}) => {
  // Store context from explicit QR/URL parameter or customer's previously linked supermarket
  const effectiveStoreParam = storeParam || getRememberedStoreId() || undefined;

  const getMatchingCachedStore = (target?: string | null): SupermarketDetails | null => {
    if (!target) return null;
    const candidate = cachedStore || getRememberedStoreDetails();
    if (!candidate) return null;
    const normalized = target.trim().toLowerCase();
    if (
      (candidate.supermercadoId && candidate.supermercadoId.toLowerCase() === normalized) ||
      (candidate.uid && candidate.uid.toLowerCase() === normalized)
    ) {
      return candidate;
    }
    return findSupermarketMatch([candidate], target) || null;
  };

  const [activeTab, setActiveTab] = useState<'login' | 'register'>(() => {
    try {
      const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      const tabParam = params ? (params.get('tab') || params.get('aba') || params.get('action')) : null;
      if (effectiveStoreParam && (tabParam === 'register' || tabParam === 'cadastro')) return 'register';
    } catch (e) {}
    return 'login';
  });

  // For any supermarket landing screen, show the unobstructed vertical banner view first (unless URL explicitly asks for a form tab)
  const [showAuthForm, setShowAuthForm] = useState<boolean>(() => {
    try {
      const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      const tabParam = params ? (params.get('tab') || params.get('aba') || params.get('action')) : null;
      if (tabParam === 'register' || tabParam === 'cadastro' || tabParam === 'login') return true;
    } catch (e) {}
    return false;
  });

  useEffect(() => {
    try {
      const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      const tabParam = params ? (params.get('tab') || params.get('aba') || params.get('action')) : null;
      if (effectiveStoreParam && (tabParam === 'register' || tabParam === 'cadastro')) {
        setActiveTab('register');
        setShowAuthForm(true);
      } else if (effectiveStoreParam && tabParam === 'login') {
        setActiveTab('login');
        setShowAuthForm(true);
      } else {
        setActiveTab('login');
        setShowAuthForm(false);
      }
    } catch (e) {}
  }, [effectiveStoreParam]);

  const [matchedStore, setMatchedStore] = useState<SupermarketDetails | null>(() => {
    if (!effectiveStoreParam) return null;
    return findSupermarketMatch(supermarkets, effectiveStoreParam) || getMatchingCachedStore(effectiveStoreParam);
  });

  useEffect(() => {
    if (!effectiveStoreParam) {
      setMatchedStore(null);
      return;
    }
    const directMatch = findSupermarketMatch(supermarkets, effectiveStoreParam);
    if (directMatch) {
      setMatchedStore(directMatch);
      const idToSave = directMatch.supermercadoId || directMatch.uid || effectiveStoreParam;
      saveRememberedStore(idToSave, directMatch);
    } else {
      const cachedMatch = getMatchingCachedStore(effectiveStoreParam);
      if (cachedMatch) {
        setMatchedStore(cachedMatch);
      }
      // Async refresh from Firestore to always show the latest saved supermarket image/logo/colors
      (async () => {
        try {
          const tenants = await getTenantsFromFirestore();
          const firestoreMatch = findSupermarketMatch(tenants, effectiveStoreParam);
          if (firestoreMatch) {
            setMatchedStore(firestoreMatch);
            const idToSave = firestoreMatch.supermercadoId || firestoreMatch.uid || effectiveStoreParam;
            saveRememberedStore(idToSave, firestoreMatch);
          }
        } catch (e) {
          console.warn('Erro ao carregar dados do supermercado no login:', e);
        }
      })();
    }
  }, [supermarkets, effectiveStoreParam, cachedStore]);

  const [loginSuccessMsg, setLoginSuccessMsg] = useState<string | null>(null);
  
  const targetStore =
    matchedStore ||
    (effectiveStoreParam
      ? (findSupermarketMatch(supermarkets, effectiveStoreParam) || getMatchingCachedStore(effectiveStoreParam))
      : null);
  const targetStoreName = targetStore?.nomeFantasia || targetStore?.razaoSocial || (effectiveStoreParam ? 'Supermercado' : '');
  const canonicalStoreId = targetStore ? (targetStore.supermercadoId || targetStore.uid) : (effectiveStoreParam || undefined);

  // Per-store branding settings with 4+ color support
  const primaryBrandColor = targetStore?.primaryColor || '#0284c7';
  const secondaryBrandColor = targetStore?.secondaryColor || '#38bdf8';
  const tertiaryBrandColor = targetStore?.tertiaryColor || '#3b82f6';
  const quaternaryBrandColor = targetStore?.quaternaryColor || '#0f172a';
  const brandExtraColors = Array.isArray(targetStore?.brandColors) ? targetStore.brandColors : [];
  const brandSplashImage = targetStore?.splashImageUrl || 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1080&h=1920&q=80';
  const storeOperatingStatus = targetStore ? getStoreOperatingStatus(targetStore) : null;

  const handleClearStoreContext = () => {
    clearRememberedStore();
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('store');
      url.searchParams.delete('supermarket');
      url.searchParams.delete('loja');
      url.searchParams.delete('tenant');
      url.searchParams.delete('id');
      window.history.replaceState({}, '', url.pathname);
    } catch (e) {}
    setMatchedStore(null);
    setActiveTab('login');
    if (onClearStoreParam) {
      onClearStoreParam();
    }
  };
  
  // Login State
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginReadOnly, setLoginReadOnly] = useState(true);

  // Register State - Exclusively for clients (supermarket registration is managed by Admin Geral)
  const [role] = useState<'cliente'>('cliente');
  const [regName, setRegName] = useState(''); // Client Name or Supermarket Nome Fantasia
  const [regRazaoSocial, setRegRazaoSocial] = useState(''); // Supermarket Razão Social
  const [regDoc, setRegDoc] = useState(''); // CPF for client, CNPJ for supermarket
  const [regInscricaoEstadual, setRegInscricaoEstadual] = useState(''); // Supermarket IE
  const [regInscricaoMunicipal, setRegInscricaoMunicipal] = useState(''); // Supermarket IM
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regReadOnly, setRegReadOnly] = useState(true);
  const [regCep, setRegCep] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regBairro, setRegBairro] = useState('');
  const [regCidade, setRegCidade] = useState('');
  const [regEstado, setRegEstado] = useState('');
  const [regLogoUrl, setRegLogoUrl] = useState('');
  const [regAceitaCompraOnline, setRegAceitaCompraOnline] = useState<boolean>(true);

  // Step 2 Completion State (If Google or incomplete registration)
  const [pendingUser, setPendingUser] = useState<UserProfile | null>(null);
  const [step, setStep] = useState<'auth' | 'complete-profile'>('auth');

  // UI state
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasAdminSession, setHasAdminSession] = useState(false);

  // Function to switch tabs and guarantee credentials fields are completely cleared
  const handleSwitchTab = (tab: 'login' | 'register') => {
    setActiveTab(tab);
    setErrorMessage(null);
    setLoginEmail('');
    setLoginPassword('');
    setRegEmail('');
    setRegPassword('');
    setLoginReadOnly(true);
    setRegReadOnly(true);
  };

  // Reset all credential fields on mount and whenever activeTab changes to prevent browser autofill spillover
  useEffect(() => {
    const clearFields = () => {
      setLoginEmail('');
      setLoginPassword('');
      setRegEmail('');
      setRegPassword('');
    };

    clearFields();
    const t1 = setTimeout(clearFields, 50);
    const t2 = setTimeout(clearFields, 150);
    const t3 = setTimeout(clearFields, 350);
    const t4 = setTimeout(clearFields, 600);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, [activeTab]);

  useEffect(() => {
    try {
      const sessionUser = sessionStorage.getItem('promoMarketUser');
      if (sessionUser) {
        const parsed = JSON.parse(sessionUser);
        if (parsed.role === 'admin') setHasAdminSession(true);
      }
    } catch (e) {}
  }, []);

  // Helper for logo upload
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 3 * 1024 * 1024) {
        setErrorMessage("A imagem da logo deve ter no máximo 3MB.");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setRegLogoUrl(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  // Helper for ViaCEP lookup
  const handleCepBlur = async (cepValue: string) => {
    const cleanCep = cepValue.replace(/\D/g, '');
    if (cleanCep.length === 8) {
      try {
        const res = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`);
        const data = await res.json();
        if (!data.erro) {
          if (data.logradouro) setRegAddress(data.logradouro);
          if (data.bairro) setRegBairro(data.bairro);
          if (data.localidade) setRegCidade(data.localidade);
          if (data.uf) setRegEstado(data.uf);
        }
      } catch (err) {
        console.log("ViaCEP lookup error:", err);
      }
    }
  };

  // Google Login
  const handleGoogleLogin = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const { user } = await loginWithGoogleAuth(role);
      if (!user.cadastroCompleto && user.role !== 'admin') {
        setPendingUser(user);
        setStep('complete-profile');
      } else {
        setLoginSuccessMsg(`Login efetuado com sucesso! Abrindo...`);
        setTimeout(() => {
          onLogin(user);
        }, 300);
      }
    } catch (err: any) {
      console.error("Erro no login com Google:", err);
      if (err.code === 'auth/popup-closed-by-user') {
        setErrorMessage("A janela de login com Google foi fechada.");
      } else if (err.code === 'auth/cancelled-popup-request') {
        setErrorMessage("Operação cancelada.");
      } else {
        setErrorMessage(err?.message || "Erro ao autenticar com o Google.");
      }
    } finally {
      setLoading(false);
    }
  };

  // Email/Password Login
  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail || !loginPassword) return;
    setLoading(true);
    setErrorMessage(null);

    const cleanInput = loginEmail.trim();

    try {
      const { user } = await loginWithFirebaseAuth(cleanInput, loginPassword.trim());

      if (user.role === 'admin') {
        setLoginSuccessMsg(`Identificado como ${user.nome}! Abrindo Painel Geral...`);
        setTimeout(() => onLogin(user), 300);
        return;
      }

      if (user.role === 'supermercado') {
        setLoginSuccessMsg(`Acesso liberado: ${user.nome || user.nomeFantasia}! Abrindo painel do supermercado...`);
        setTimeout(() => onLogin(user), 400);
        return;
      }

      if (!user.cadastroCompleto) {
        setPendingUser(user);
        setStep('complete-profile');
      } else {
        const identifiedStore = user.registeredSupermarketName || (user.registeredSupermarketId ? 'Supermercado Parceiro' : null);
        if (identifiedStore) {
          setLoginSuccessMsg(`Supermercado identificado: ${identifiedStore}! Abrindo loja...`);
        } else {
          setLoginSuccessMsg('Login efetuado com sucesso! Abrindo...');
        }
        setTimeout(() => onLogin(user), 400);
      }
    } catch (err: any) {
      console.error("Erro no login:", err);
      setErrorMessage(err?.message || "Erro ao realizar login. Verifique seus dados e tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  // Email/Password Registration
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regEmail || !regPassword) return;
    setLoading(true);
    setErrorMessage(null);

    const cleanEmail = regEmail.toLowerCase().trim();

    // Check if email already registered in Firestore
    try {
      const existingUser = await getUserByEmailFromFirestore(cleanEmail);
      if (existingUser) {
        setErrorMessage("Este e-mail já está cadastrado. Faça login na aba 'ENTRAR'.");
        setLoading(false);
        return;
      }
    } catch (checkErr) {
      console.warn("Aviso ao verificar e-mail no Firestore:", checkErr);
    }

    if (regPassword.length < 6) {
      setErrorMessage("A senha deve ter pelo menos 6 caracteres para ser aceita pelo Firebase Authentication.");
      setLoading(false);
      return;
    }

    let uid = `user-reg-${Date.now()}`;
    let authCreated = false;
    try {
      console.log(`[FirebaseAuth] Tentando registrar cliente no Firebase Auth: ${cleanEmail}`);
      const userCred = await createUserWithEmailAndPassword(auth, cleanEmail, regPassword);
      uid = userCred.user.uid;
      authCreated = true;
      console.log(`[FirebaseAuth] Usuário criado com sucesso no Firebase Authentication! UID: ${uid}`);
    } catch (err: any) {
      console.error("[FirebaseAuth] Erro ao criar usuário no Firebase Authentication:", err.code, err.message);
      if (err.code === 'auth/email-already-in-use') {
        setErrorMessage("Este e-mail já está cadastrado. Faça login na aba 'ENTRAR'.");
        setLoading(false);
        return;
      } else if (err.code === 'auth/operation-not-allowed') {
        console.warn(
          "⚠️ ATENÇÃO: O provedor 'E-mail/Senha' está DESATIVADO no Console do Firebase!\n" +
          "Para que os clientes apareçam na aba 'Authentication > Users' do Firebase:\n" +
          "1. Acesse o Console do Firebase (https://console.firebase.google.com)\n" +
          "2. Entre no projeto 'promomarket-promocoes'\n" +
          "3. Vá em 'Authentication' > aba 'Sign-in method'\n" +
          "4. Clique em 'E-mail/Senha' (Email/Password), ative a chave e clique em 'Salvar'."
        );
        // Não bloqueia o usuário caso o provedor ainda esteja pendente de ativação no console,
        // mas emite alerta explicativo no console e prossegue para salvar os dados no Firestore.
      } else if (err.code === 'auth/invalid-email') {
        setErrorMessage("O formato de e-mail inserido é inválido.");
        setLoading(false);
        return;
      } else if (err.code === 'auth/weak-password') {
        setErrorMessage("A senha escolhida é muito fraca. Insira no mínimo 6 caracteres.");
        setLoading(false);
        return;
      }
    }

    const userProfile: UserProfile = {
      uid,
      nome: role === 'supermercado' ? (regName || regRazaoSocial) : regName,
      razaoSocial: role === 'supermercado' ? regRazaoSocial : undefined,
      nomeFantasia: role === 'supermercado' ? regName : undefined,
      email: cleanEmail,
      role: role,
      senha: regPassword,
      senhaProvisoria: regPassword,
      documento: regDoc,
      cpf: role === 'cliente' ? regDoc : undefined,
      cnpj: role === 'supermercado' ? regDoc : undefined,
      inscricaoEstadual: role === 'supermercado' ? regInscricaoEstadual : undefined,
      inscricaoMunicipal: role === 'supermercado' ? regInscricaoMunicipal : undefined,
      phone: regPhone,
      address: regAddress,
      bairro: regBairro,
      cidade: regCidade,
      estado: regEstado,
      cep: regCep,
      logoUrl: role === 'supermercado' ? regLogoUrl : undefined,
      aceitaCompraOnline: role === 'supermercado' ? regAceitaCompraOnline : true,
      cadastroCompleto: true,
      registeredSupermarketId: canonicalStoreId,
      registeredSupermarketName: targetStoreName || undefined,
      supermercadoId: role === 'supermercado' ? uid : canonicalStoreId,
      createdAt: new Date().toISOString()
    };

    try {
      await saveUserToFirestore(userProfile);

      if (role === 'cliente') {
        await saveClientDetailsToFirestore(uid, {
          cpf: regDoc,
          phone: regPhone,
          cep: regCep,
          address: regAddress,
          registeredSupermarketId: canonicalStoreId,
          registeredSupermarketName: targetStoreName || undefined
        });
      } else {
        await saveSupermarketDetailsToFirestore(uid, {
          razaoSocial: regRazaoSocial || regName,
          nomeFantasia: regName || regRazaoSocial,
          cnpj: regDoc,
          inscricaoEstadual: regInscricaoEstadual,
          inscricaoMunicipal: regInscricaoMunicipal,
          phone: regPhone,
          address: regAddress,
          bairro: regBairro,
          cidade: regCidade,
          estado: regEstado,
          cep: regCep,
          logoUrl: regLogoUrl,
          aceitaCompraOnline: regAceitaCompraOnline
        });
      }

      // Register / sync with server API
      await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...userProfile, password: regPassword, storeParam })
      }).catch(err => console.warn('Aviso de registro com servidor:', err));

      if (targetStoreName) {
        setLoginSuccessMsg(`Cadastro realizado com sucesso no ${targetStoreName}! Abrindo loja...`);
        setTimeout(() => {
          onLogin(userProfile);
        }, 600);
      } else {
        onLogin(userProfile);
      }
    } catch (saveErr) {
      console.error("Erro ao salvar no Firestore:", saveErr);
      onLogin(userProfile);
    } finally {
      setLoading(false);
    }
  };

  // Complete profile form submission
  const handleCompleteProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingUser) return;

    setLoading(true);
    const uid = pendingUser.uid;

    if (pendingUser.role === 'cliente') {
      await saveClientDetailsToFirestore(uid, {
        cpf: regDoc,
        phone: regPhone,
        cep: regCep,
        address: regAddress
      });
    } else {
      await saveSupermarketDetailsToFirestore(uid, {
        razaoSocial: regRazaoSocial || regName || pendingUser.nome,
        nomeFantasia: regName || regRazaoSocial || pendingUser.nome,
        cnpj: regDoc,
        inscricaoEstadual: regInscricaoEstadual,
        inscricaoMunicipal: regInscricaoMunicipal,
        phone: regPhone,
        address: regAddress,
        bairro: regBairro,
        cidade: regCidade,
        estado: regEstado,
        cep: regCep,
        logoUrl: regLogoUrl,
        aceitaCompraOnline: regAceitaCompraOnline
      });
    }

    const updatedProfile: UserProfile = {
      ...pendingUser,
      nome: role === 'supermercado' ? (regName || regRazaoSocial) : (regName || pendingUser.nome),
      razaoSocial: pendingUser.role === 'supermercado' ? regRazaoSocial : undefined,
      nomeFantasia: pendingUser.role === 'supermercado' ? regName : undefined,
      documento: regDoc,
      inscricaoEstadual: regInscricaoEstadual,
      inscricaoMunicipal: regInscricaoMunicipal,
      phone: regPhone,
      address: regAddress,
      bairro: regBairro,
      cidade: regCidade,
      estado: regEstado,
      cep: regCep,
      logoUrl: regLogoUrl,
      aceitaCompraOnline: regAceitaCompraOnline,
      cadastroCompleto: true
    };

    await saveUserToFirestore(updatedProfile);

    // Sync with server API
    await fetch('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatedProfile)
    }).catch(err => console.warn('Aviso de sincronização com servidor:', err));

    setLoading(false);
    onLogin(updatedProfile);
  };

  // Branded supermarket vertical 9:16 landing screen (exact match to StoreSettingsTab preview)
  if (targetStore && !showAuthForm && step === 'auth') {
    const hasCustomSplash = Boolean(targetStore.splashImageUrl && targetStore.splashImageUrl.trim() !== '');
    const paletteDots = [
      primaryBrandColor,
      secondaryBrandColor,
      tertiaryBrandColor,
      quaternaryBrandColor,
      ...brandExtraColors
    ];

    return (
      <div className="min-h-[100dvh] w-full bg-slate-950 flex items-center justify-center sm:p-4 relative overflow-hidden select-none">
        {/* Ambient blurred backdrop on larger screens */}
        <div
          className="hidden sm:block absolute inset-0 bg-cover bg-center blur-2xl scale-110 opacity-30 pointer-events-none"
          style={{ backgroundImage: `url(${brandSplashImage})` }}
        />

        {/* Mobile-proportioned full vertical artwork screen (edge-to-edge on mobile) */}
        <div
          className="relative z-10 w-full min-h-[100dvh] sm:min-h-[760px] sm:h-[92dvh] sm:max-h-[900px] sm:max-w-[430px] sm:rounded-[38px] sm:border sm:border-slate-800/90 sm:shadow-2xl overflow-hidden flex flex-col justify-between p-5 sm:p-6 bg-slate-950"
          style={{
            backgroundImage: `url(${brandSplashImage})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center'
          }}
        >
          {/* Subtle top & bottom dark vignette so badges and buttons remain crisp without hiding the logo artwork */}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-slate-950/60 pointer-events-none" />

          {/* Top Bar: SUPERMERCADO OFICIAL & ABERTO/FECHADO */}
          <div className="relative z-10 flex items-center justify-between pt-1">
            <span
              className="text-[11px] font-black uppercase tracking-wide px-3.5 py-1.5 rounded-full border text-white shadow-md backdrop-blur-sm"
              style={{
                backgroundColor: `${primaryBrandColor}80`,
                borderColor: tertiaryBrandColor || primaryBrandColor
              }}
            >
              Supermercado Oficial
            </span>

            {storeOperatingStatus && (
              <span
                className={`text-[11px] font-black uppercase px-3 py-1.5 rounded-full shadow-md ${
                  storeOperatingStatus.isOpen
                    ? 'bg-emerald-500/95 text-white'
                    : 'bg-amber-500/95 text-slate-950'
                }`}
              >
                {storeOperatingStatus.isOpen ? '● Aberto' : '○ Fechado'}
              </span>
            )}
          </div>

          {/* Center: Clean & unobstructed when store has a vertical splash image; show logo fallback only if no custom splash */}
          <div className="relative z-10 text-center flex flex-col items-center my-auto py-4">
            {!hasCustomSplash && targetStore.logoUrl && (
              <div
                className="mb-4 p-3 rounded-3xl bg-slate-950/75 backdrop-blur-md border shadow-2xl"
                style={{ borderColor: `${primaryBrandColor}60` }}
              >
                <img
                  src={targetStore.logoUrl}
                  alt={targetStoreName}
                  className="max-h-28 max-w-[220px] object-contain mx-auto rounded-xl"
                />
              </div>
            )}
            {!hasCustomSplash && !targetStore.logoUrl && (
              <h1 className="text-3xl font-black text-white drop-shadow-2xl tracking-tight mb-3">
                {targetStoreName}
              </h1>
            )}

            {/* Floating Operating Hours pill */}
            {storeOperatingStatus && (
              <div
                className="px-4 py-1.5 rounded-full border backdrop-blur-md shadow-xl"
                style={{
                  backgroundColor: 'rgba(15, 23, 42, 0.78)',
                  borderColor: tertiaryBrandColor || 'rgba(255, 255, 255, 0.2)'
                }}
              >
                <p className="text-xs text-emerald-300 font-bold flex items-center justify-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{storeOperatingStatus.todaySchedule}</span>
                </p>
              </div>
            )}
          </div>

          {/* Bottom Actions: Exact match to preview buttons + color dots */}
          <div className="relative z-10 space-y-2.5 pb-1">
            <button
              type="button"
              onClick={() => {
                handleSwitchTab('login');
                setShowAuthForm(true);
              }}
              className="w-full py-3.5 rounded-2xl text-sm font-black text-white shadow-lg flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
              style={{
                backgroundColor: primaryBrandColor,
                boxShadow: `0 6px 18px ${primaryBrandColor}65`
              }}
            >
              <span>Entrar na Minha Conta</span>
            </button>

            <button
              type="button"
              onClick={() => {
                handleSwitchTab('register');
                setShowAuthForm(true);
              }}
              className="w-full py-3 rounded-2xl text-xs font-extrabold bg-slate-950/80 backdrop-blur-sm border flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
              style={{
                borderColor: secondaryBrandColor,
                color: secondaryBrandColor
              }}
            >
              <span>Criar Cadastro no Supermercado</span>
            </button>

            {/* Store palette dots */}
            <div className="flex items-center justify-center gap-1.5 pt-1.5">
              {paletteDots.map((color, idx) => (
                <span
                  key={`${color}-${idx}`}
                  className="w-3 h-3 rounded-full border border-white/25 shadow-sm"
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>

            {/* Subtle store switch link */}
            <div className="text-center pt-1">
              <button
                type="button"
                onClick={handleClearStoreContext}
                className="text-[11px] text-slate-400/90 hover:text-white font-medium transition-colors cursor-pointer"
                title="Desvincular deste supermercado e escolher outro"
              >
                Trocar de supermercado
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div 
      className="min-h-screen flex flex-col justify-center items-center p-3 sm:p-6 relative overflow-x-hidden bg-slate-950"
      style={{
        backgroundImage: targetStore ? `url(${brandSplashImage})` : undefined,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed'
      }}
    >
      {/* High-contrast backdrop overlay — softer for branded stores so the saved supermarket artwork stays clearly visible */}
      <div
        className={`absolute inset-0 pointer-events-none ${
          targetStore ? 'bg-slate-950/60 backdrop-blur-[2px]' : 'bg-slate-950/85 backdrop-blur-md'
        }`}
      />

      {/* Decorative ambient lighting based on store colors (supports 4+ colors) */}
      <div 
        className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full blur-3xl pointer-events-none opacity-20"
        style={{ backgroundColor: primaryBrandColor }}
      />
      <div 
        className="absolute bottom-1/4 right-1/4 w-[400px] h-[400px] rounded-full blur-3xl pointer-events-none opacity-15"
        style={{ backgroundColor: secondaryBrandColor }}
      />
      <div 
        className="absolute bottom-1/3 left-1/4 w-[350px] h-[350px] rounded-full blur-3xl pointer-events-none opacity-15"
        style={{ backgroundColor: tertiaryBrandColor }}
      />

      {/* Main Container - Focused, clean and centered card */}
      <div 
        className="w-full max-w-md bg-slate-900/90 backdrop-blur-xl border rounded-3xl shadow-2xl relative z-10 overflow-hidden"
        style={{ borderColor: targetStore ? `${tertiaryBrandColor}50` : 'rgba(30, 41, 59, 0.9)' }}
      >
        <div className="p-6 sm:p-8">
          
          {/* Header */}
          <div className="text-center mb-6">
            <div className="flex flex-col items-center mb-2">
              {targetStore ? (
                <>
                  {step === 'auth' && (
                    <div className="w-full flex justify-start mb-2">
                      <button
                        type="button"
                        onClick={() => setShowAuthForm(false)}
                        className="text-xs font-bold text-slate-300 hover:text-white px-3 py-1.5 rounded-full bg-slate-950/80 border border-slate-700/80 hover:border-slate-500 transition-all cursor-pointer"
                      >
                        ← Voltar
                      </button>
                    </div>
                  )}
                  {targetStore.logoUrl && (
                    <div
                      className="mb-3 p-2 rounded-2xl bg-slate-950/80 border shadow-lg max-w-[180px]"
                      style={{ borderColor: `${primaryBrandColor}50` }}
                    >
                      <img
                        src={targetStore.logoUrl}
                        alt={targetStoreName}
                        className="max-h-16 max-w-[160px] object-contain mx-auto rounded-lg"
                      />
                    </div>
                  )}
                  <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                    {targetStoreName}
                  </h2>
                </>
              ) : (
                <>
                  <div className="inline-flex p-3 rounded-2xl bg-gradient-to-tr from-sky-500 to-blue-600 shadow-lg shadow-sky-500/20 mb-3">
                    <Store className="w-8 h-8 text-white" />
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                    PromoMarket
                  </h2>
                </>
              )}

              <p className="text-xs text-slate-300 mt-0.5 max-w-xs">
                {targetStore ? 'Acesse sua conta ou cadastre-se para aproveitar as ofertas' : 'Portal de Acesso: Clientes, Supermercados e Admin Geral'}
              </p>

              {/* Operating Status and Hours badge */}
              {storeOperatingStatus && (
                <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
                  <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider flex items-center gap-1.5 border ${
                    storeOperatingStatus.isOpen 
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' 
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  }`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${storeOperatingStatus.isOpen ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                    {storeOperatingStatus.isOpen ? 'Aberto Agora' : 'Fechado no Momento'}
                  </span>
                  <span className="text-[11px] text-slate-300 flex items-center gap-1 bg-slate-800/80 px-2 py-0.5 rounded-full border border-slate-700">
                    <Clock className="w-3 h-3 text-emerald-400" />
                    <span>{storeOperatingStatus.todaySchedule}</span>
                  </span>
                </div>
              )}
            </div>
          </div>

        {/* Success Alert */}
        {loginSuccessMsg && (
          <div className="mb-4 p-3 bg-emerald-500/15 border border-emerald-500/40 rounded-xl flex items-center space-x-2.5 text-xs text-emerald-300 animate-pulse">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="font-semibold">{loginSuccessMsg}</span>
          </div>
        )}

        {/* Error Alert */}
        {errorMessage && (
          <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-xl flex items-start space-x-2 text-xs text-red-300">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Step 2: Complete Registration Form if pending */}
        {step === 'complete-profile' && pendingUser ? (
          <div className="space-y-4">
            <div className="bg-sky-500/10 border border-sky-500/30 p-3 rounded-xl text-center">
              <h3 className="text-sm font-bold text-sky-400">
                {pendingUser.role === 'supermercado' ? '🏬 Cadastro do Supermercado' : '🛒 Cadastro do Cliente'}
              </h3>
              <p className="text-xs text-slate-300 mt-1">
                {pendingUser.role === 'supermercado' 
                  ? 'Complete os dados da sua loja para publicar ofertas' 
                  : 'Complete seus dados para visualizar ofertas da sua região'}
              </p>
            </div>

            <form onSubmit={handleCompleteProfileSubmit} className="space-y-3">
              {pendingUser.role === 'supermercado' ? (
                <>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1 font-medium">Nome da Razão Social *</label>
                    <input
                      type="text"
                      placeholder="Ex: Comercial Silva Alimentos Ltda"
                      value={regRazaoSocial}
                      onChange={(e) => setRegRazaoSocial(e.target.value)}
                      required
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-slate-300 mb-1 font-medium">Nome Fantasia *</label>
                    <input
                      type="text"
                      placeholder="Ex: Supermercado Silva"
                      value={regName || pendingUser.nome}
                      onChange={(e) => setRegName(e.target.value)}
                      required
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-xs text-slate-300 mb-1 font-medium">CNPJ *</label>
                      <input
                        type="text"
                        placeholder="00.000.000/0001-00"
                        value={regDoc}
                        onChange={(e) => setRegDoc(e.target.value)}
                        required
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1 font-medium">Inscrição Estadual</label>
                      <input
                        type="text"
                        placeholder="000.000.000.000"
                        value={regInscricaoEstadual}
                        onChange={(e) => setRegInscricaoEstadual(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1 font-medium">Inscrição Municipal</label>
                      <input
                        type="text"
                        placeholder="00000000"
                        value={regInscricaoMunicipal}
                        onChange={(e) => setRegInscricaoMunicipal(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs text-slate-300 mb-1 font-medium">Telefone / WhatsApp *</label>
                      <input
                        type="text"
                        placeholder="(00) 00000-0000"
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        required
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1 font-medium">CEP *</label>
                      <input
                        type="text"
                        placeholder="00000-000"
                        value={regCep}
                        onChange={(e) => setRegCep(e.target.value)}
                        onBlur={(e) => handleCepBlur(e.target.value)}
                        required
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-5 gap-2">
                    <div className="col-span-2">
                      <label className="block text-xs text-slate-300 mb-1 font-medium">Cidade *</label>
                      <input
                        type="text"
                        placeholder="São Paulo"
                        value={regCidade}
                        onChange={(e) => setRegCidade(e.target.value)}
                        required
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs text-slate-300 mb-1 font-medium">Bairro *</label>
                      <input
                        type="text"
                        placeholder="Centro"
                        value={regBairro}
                        onChange={(e) => setRegBairro(e.target.value)}
                        required
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-300 mb-1 font-medium">UF *</label>
                      <input
                        type="text"
                        placeholder="SP"
                        maxLength={2}
                        value={regEstado}
                        onChange={(e) => setRegEstado(e.target.value.toUpperCase())}
                        required
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-xs text-white uppercase text-center focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-300 mb-1 font-medium">Endereço da Loja *</label>
                    <input
                      type="text"
                      placeholder="Av. Principal, 100"
                      value={regAddress}
                      onChange={(e) => setRegAddress(e.target.value)}
                      required
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-slate-300 mb-1 font-medium">Logo da Empresa</label>
                    <div className="flex items-center space-x-3 bg-slate-950 border border-slate-800 p-2.5 rounded-xl">
                      {regLogoUrl ? (
                        <img src={regLogoUrl} alt="Logo preview" className="w-10 h-10 object-contain rounded-lg bg-slate-900 border border-slate-700" />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500">
                          <Building2 className="w-5 h-5" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <input
                          type="file"
                          accept="image/*"
                          id="step2-supermarket-logo-input"
                          onChange={handleLogoUpload}
                          className="hidden"
                        />
                        <label
                          htmlFor="step2-supermarket-logo-input"
                          className="inline-block bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer transition-colors"
                        >
                          Galeria de fotos / PC
                        </label>
                        <span className="block text-[10px] text-slate-500 mt-0.5 truncate">
                          {regLogoUrl ? 'Logo selecionada' : 'Escolha a imagem da logo'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Vendas Online pelo App:
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setRegAceitaCompraOnline(true)}
                        className={`p-2 rounded-xl border text-left transition-all flex items-start space-x-2 ${
                          regAceitaCompraOnline
                            ? 'border-emerald-500 bg-emerald-500/10 text-white ring-1 ring-emerald-500/30'
                            : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <CheckCircle2 className={`w-4 h-4 shrink-0 mt-0.5 ${regAceitaCompraOnline ? 'text-emerald-400' : 'text-slate-500'}`} />
                        <div>
                          <span className="block text-xs font-bold leading-tight">Aceita Compra Online</span>
                          <span className="text-[9px] text-slate-400 block mt-0.5">Pedidos via app</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setRegAceitaCompraOnline(false)}
                        className={`p-2 rounded-xl border text-left transition-all flex items-start space-x-2 ${
                          !regAceitaCompraOnline
                            ? 'border-red-500 bg-red-500/10 text-white ring-1 ring-red-500/30'
                            : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <AlertCircle className={`w-4 h-4 shrink-0 mt-0.5 ${!regAceitaCompraOnline ? 'text-red-400' : 'text-slate-500'}`} />
                        <div>
                          <span className="block text-xs font-bold leading-tight">Não Aceita Compra Online</span>
                          <span className="text-[9px] text-slate-400 block mt-0.5">Apenas divulgação</span>
                        </div>
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">CPF</label>
                    <input
                      type="text"
                      placeholder="000.000.000-00"
                      value={regDoc}
                      onChange={(e) => setRegDoc(e.target.value)}
                      required
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Telefone / WhatsApp</label>
                    <input
                      type="text"
                      placeholder="(00) 00000-0000"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      required
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">CEP</label>
                    <input
                      type="text"
                      placeholder="00000-000"
                      value={regCep}
                      onChange={(e) => setRegCep(e.target.value)}
                      required
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Endereço e Número</label>
                    <input
                      type="text"
                      placeholder="Rua, Número, Bairro"
                      value={regAddress}
                      onChange={(e) => setRegAddress(e.target.value)}
                      required
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full text-white font-bold py-2.5 px-4 rounded-xl text-xs transition-all shadow-lg active:scale-95 disabled:opacity-50 mt-2 cursor-pointer"
                style={{
                  backgroundColor: primaryBrandColor,
                  boxShadow: `0 4px 14px ${primaryBrandColor}40`
                }}
              >
                {loading ? 'Salvando no Firestore...' : 'Finalizar Cadastro'}
              </button>
            </form>
          </div>
        ) : (
          <>
            {/* Tabs Navigation (Both in Store Context and Neutral Mode) */}
            <div className="flex border-b border-slate-800 mb-6">
              <button
                type="button"
                id="tab-login-btn"
                onClick={() => handleSwitchTab('login')}
                className="flex-1 py-2.5 text-xs font-bold tracking-wider uppercase transition-all border-b-2 flex items-center justify-center space-x-1.5 cursor-pointer"
                style={activeTab === 'login' ? { borderColor: primaryBrandColor, color: primaryBrandColor } : { borderColor: 'transparent', color: '#94a3b8' }}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Já tenho conta</span>
              </button>
              <button
                type="button"
                id="tab-register-btn"
                onClick={() => handleSwitchTab('register')}
                className="flex-1 py-2.5 text-xs font-bold tracking-wider uppercase transition-all border-b-2 flex items-center justify-center space-x-1.5 cursor-pointer"
                style={activeTab === 'register' ? { borderColor: primaryBrandColor, color: primaryBrandColor } : { borderColor: 'transparent', color: '#94a3b8' }}
              >
                <User className="w-3.5 h-3.5" />
                <span>Cadastrar-se</span>
              </button>
            </div>

            {/* TAB 1: LOGIN FORM */}
            {activeTab === 'login' && (
              <div className="space-y-4">
                {!targetStore && (
                  <div className="p-3 bg-slate-950/80 border border-slate-800/80 rounded-xl text-left space-y-1">
                    <div className="flex items-center space-x-1.5 text-sky-400 text-xs font-bold">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Portal de Acesso Geral</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      • <strong>Proprietário / Admin:</strong> acesse com <code className="text-sky-300">enikersom2020@gmail.com</code> ou <code className="text-sky-300">admingeral@gmail.com</code>.<br />
                      • <strong>Supermercados:</strong> utilize seu e-mail cadastrado ou CNPJ.<br />
                      • <strong>Clientes:</strong> acesse com seu e-mail ou crie seu cadastro ao lado.
                    </p>
                  </div>
                )}

                <form key="form-login-tab" onSubmit={handleEmailLogin} className="space-y-3" autoComplete="off">
                  {/* Invisible decoy inputs to absorb aggressive browser autofill heuristics */}
                  <div style={{ position: 'absolute', top: '-9999px', left: '-9999px', opacity: 0, height: 0, width: 0, overflow: 'hidden' }}>
                    <input type="text" name="decoy_login_user" tabIndex={-1} autoComplete="off" />
                    <input type="password" name="decoy_login_pwd" tabIndex={-1} autoComplete="off" />
                  </div>

                  <div>
                    <label className="block text-xs text-slate-300 mb-1 font-medium">E-mail ou CNPJ do Supermercado</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        name="auth_user_identity"
                        id="auth_user_identity"
                        autoComplete="off"
                        data-lpignore="true"
                        data-1p-ignore="true"
                        placeholder="seu@email.com ou CNPJ da loja"
                        value={loginEmail}
                        readOnly={loginReadOnly}
                        onFocus={(e) => {
                          setLoginReadOnly(false);
                          e.currentTarget.removeAttribute('readonly');
                        }}
                        onMouseDown={(e) => {
                          setLoginReadOnly(false);
                          e.currentTarget.removeAttribute('readonly');
                        }}
                        onTouchStart={(e) => {
                          setLoginReadOnly(false);
                          e.currentTarget.removeAttribute('readonly');
                        }}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        required
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3.5 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-300 mb-1 font-medium">Senha</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                      <input
                        type={showLoginPassword ? 'text' : 'password'}
                        name="auth_user_key"
                        id="auth_user_key"
                        autoComplete="new-password"
                        data-lpignore="true"
                        data-1p-ignore="true"
                        placeholder="******"
                        value={loginPassword}
                        readOnly={loginReadOnly}
                        onFocus={(e) => {
                          setLoginReadOnly(false);
                          e.currentTarget.removeAttribute('readonly');
                        }}
                        onMouseDown={(e) => {
                          setLoginReadOnly(false);
                          e.currentTarget.removeAttribute('readonly');
                        }}
                        onTouchStart={(e) => {
                          setLoginReadOnly(false);
                          e.currentTarget.removeAttribute('readonly');
                        }}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        required
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-10 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword(!showLoginPassword)}
                        className="absolute right-3 top-2.5 text-slate-500 hover:text-slate-300 transition-colors cursor-pointer"
                        title={showLoginPassword ? 'Ocultar senha' : 'Ver senha'}
                      >
                        {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full text-white font-bold py-2.5 px-4 rounded-xl text-xs transition-all shadow-md active:scale-95 disabled:opacity-50 cursor-pointer"
                    style={{
                      backgroundColor: primaryBrandColor,
                      boxShadow: `0 4px 14px ${primaryBrandColor}35`
                    }}
                  >
                    {loading ? 'Identificando Supermercado...' : (targetStoreName ? `Entrar no ${targetStoreName}` : 'Entrar')}
                  </button>
                </form>

                {/* Divider */}
                <div className="relative my-4 text-center">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-slate-800" />
                  </div>
                  <span className="relative bg-slate-900 px-3 text-[10px] text-slate-500 uppercase font-semibold">
                    ou continue com
                  </span>
                </div>

                {/* Google Sign In Button */}
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={loading}
                  className="w-full bg-white hover:bg-slate-100 text-slate-900 font-bold py-2.5 px-4 rounded-xl transition-all shadow-md flex items-center justify-center gap-2.5 active:scale-95 disabled:opacity-50 text-xs"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
                  </svg>
                  <span>Continuar com o Google</span>
                </button>

                {/* Footer notes / switch depending on storeParam */}
                {storeParam ? (
                  <div className="pt-3 text-center border-t border-slate-800/80">
                    <button
                      type="button"
                      onClick={() => handleSwitchTab('register')}
                      className="text-xs text-emerald-400 hover:text-emerald-300 font-bold transition-colors"
                    >
                      Ainda não é cadastrado nesta loja? Cadastre-se pelo QR Code →
                    </button>
                  </div>
                ) : (
                  <div className="pt-3 text-center border-t border-slate-800/80 space-y-1.5">
                    <p className="text-[11px] text-slate-400">
                      <span className="text-slate-300 font-semibold">Novo Cliente?</span> Para cadastrar seu acesso a um supermercado, escaneie o QR Code na loja parceira.
                    </p>
                    <p className="text-[10px] text-slate-500">
                      O credenciamento de supermercados e lojistas é de responsabilidade do Administrador Geral.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: REGISTER FORM */}
            {activeTab === 'register' && (
              <form key="form-register-tab" onSubmit={handleRegister} className="space-y-3" autoComplete="off">
                {/* Invisible decoy inputs to absorb aggressive browser autofill */}
                <div style={{ position: 'absolute', top: '-9999px', left: '-9999px', opacity: 0, height: 0, width: 0, overflow: 'hidden' }}>
                  <input type="text" name="decoy_reg_user" tabIndex={-1} autoComplete="off" />
                  <input type="password" name="decoy_reg_pwd" tabIndex={-1} autoComplete="off" />
                </div>

                {/* Client Registration Banner */}
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/25 rounded-xl flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <div className="w-8 h-8 rounded-lg bg-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                      <User className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-white block">Cadastro de Cliente</span>
                      <span className="text-[10px] text-emerald-300/80 block">
                        {targetStoreName ? `Vinculado a ${targetStoreName}` : 'Cadastro de Cliente Consumidor'}
                      </span>
                    </div>
                  </div>
                  <span className="text-[10px] bg-emerald-500/20 text-emerald-300 font-semibold px-2 py-0.5 rounded-full border border-emerald-500/30 shrink-0">
                    Consumidor
                  </span>
                </div>

                {/* Name */}
                <div>
                  <label className="block text-xs text-slate-300 mb-1 font-medium">Nome Completo *</label>
                  <input
                    type="text"
                    placeholder="Ex: Maria da Silva"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    required
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                {/* Document (CPF) */}
                <div>
                  <label className="block text-xs text-slate-300 mb-1 font-medium">CPF *</label>
                  <input
                    type="text"
                    placeholder="000.000.000-00"
                    value={regDoc}
                    onChange={(e) => setRegDoc(e.target.value)}
                    required
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                {/* Phone */}
                <div>
                  <label className="block text-xs text-slate-300 mb-1 font-medium">Telefone / WhatsApp *</label>
                  <input
                    type="text"
                    placeholder="(00) 00000-0000"
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    required
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                {/* CEP and Address for Client */}
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1 font-medium">CEP *</label>
                    <input
                      type="text"
                      placeholder="00000-000"
                      value={regCep}
                      onChange={(e) => setRegCep(e.target.value)}
                      onBlur={(e) => handleCepBlur(e.target.value)}
                      required
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs text-slate-300 mb-1 font-medium">Endereço e Número *</label>
                    <input
                      type="text"
                      placeholder="Rua, N, Bairro"
                      value={regAddress}
                      onChange={(e) => setRegAddress(e.target.value)}
                      required
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                {/* Email */}
                <div>
                  <label className="block text-xs text-slate-300 mb-1 font-medium">E-mail *</label>
                  <input
                    type="email"
                    name="novo_cliente_email"
                    id="novo_cliente_email"
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    placeholder="seu@email.com"
                    value={regEmail}
                    readOnly={regReadOnly}
                    onFocus={(e) => {
                      setRegReadOnly(false);
                      e.currentTarget.removeAttribute('readonly');
                    }}
                    onMouseDown={(e) => {
                      setRegReadOnly(false);
                      e.currentTarget.removeAttribute('readonly');
                    }}
                    onTouchStart={(e) => {
                      setRegReadOnly(false);
                      e.currentTarget.removeAttribute('readonly');
                    }}
                    onChange={(e) => setRegEmail(e.target.value)}
                    required
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                {/* Password */}
                <div>
                  <label className="block text-xs text-slate-300 mb-1 font-medium">Senha (mínimo 6 caracteres) *</label>
                  <div className="relative">
                    <input
                      type={showRegPassword ? 'text' : 'password'}
                      name="novo_cliente_senha"
                      id="novo_cliente_senha"
                      autoComplete="new-password"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      placeholder="******"
                      value={regPassword}
                      readOnly={regReadOnly}
                      onFocus={(e) => {
                        setRegReadOnly(false);
                        e.currentTarget.removeAttribute('readonly');
                      }}
                      onMouseDown={(e) => {
                        setRegReadOnly(false);
                        e.currentTarget.removeAttribute('readonly');
                      }}
                      onTouchStart={(e) => {
                        setRegReadOnly(false);
                        e.currentTarget.removeAttribute('readonly');
                      }}
                      onChange={(e) => setRegPassword(e.target.value)}
                      minLength={6}
                      required
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-3.5 pr-10 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPassword(!showRegPassword)}
                      className="absolute right-3 top-2.5 text-slate-500 hover:text-slate-300 transition-colors cursor-pointer"
                      title={showRegPassword ? 'Ocultar senha' : 'Ver senha'}
                    >
                      {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full text-white font-bold py-2.5 px-4 rounded-xl text-xs transition-all shadow-lg active:scale-95 disabled:opacity-50 mt-2 cursor-pointer"
                  style={{
                    backgroundColor: primaryBrandColor,
                    boxShadow: `0 4px 14px ${primaryBrandColor}35`
                  }}
                >
                  {loading ? 'Criando Conta...' : (targetStoreName ? `Cadastrar e Acessar ${targetStoreName}` : 'Finalizar Cadastro')}
                </button>

                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => handleSwitchTab('login')}
                    className="text-xs text-sky-400 hover:text-sky-300 font-bold transition-colors"
                  >
                    Já possui cadastro? Clique aqui para Entrar
                  </button>
                </div>
              </form>
            )}
          </>
        )}

          {targetStore && (
            <div className="mt-6 pt-3 border-t border-slate-800/70 text-center">
              <button
                type="button"
                onClick={handleClearStoreContext}
                className="text-[11px] text-slate-400 hover:text-slate-200 font-medium transition-colors cursor-pointer"
                title="Desvincular deste supermercado e escolher outro"
              >
                Trocar de supermercado
              </button>
            </div>
          )}

          </div>
        </div>
      </div>
  );
};
