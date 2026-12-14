const { useState, useEffect, useRef } = React;
    const motion = window.Motion?.motion || window.FramerMotion?.motion || {
      div: (props) => <div {...props} />,
      button: (props) => <button {...props} />,
      span: (props) => <span {...props} />
    };
    const AnimatePresence = window.Motion?.AnimatePresence || window.FramerMotion?.AnimatePresence || (({ children }) => <>{children}</>);

    // Unified 1.5px Stroke Precision Icon System
    const Icons = {
      Transceiver: ({ className = "w-5 h-5" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8.5 16.5a5 5 0 017 0M5.5 13.5a9.2 9.2 0 0113 0M2.5 10.5a13.5 13.5 0 0119 0" />
          <circle cx="12" cy="19.5" r="1.25" fill="currentColor" stroke="none" />
        </svg>
      ),
      Drive: ({ className = "w-5 h-5" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <rect x="3" y="4" width="18" height="16" rx="3" />
          <path strokeLinecap="round" d="M3 14h18" />
          <circle cx="16.5" cy="17" r="1" fill="currentColor" stroke="none" />
          <path strokeLinecap="round" d="M7 17h4" />
        </svg>
      ),
      Folder: ({ className = "w-5 h-5" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 7.5A2.5 2.5 0 015.5 5h3.8a2 2 0 011.56.75l1.28 1.5a2 2 0 001.56.75H18.5A2.5 2.5 0 0121 10.5v6A2.5 2.5 0 0118.5 19h-13A2.5 2.5 0 013 16.5v-9z" />
        </svg>
      ),
      File: ({ className = "w-5 h-5" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M7 3.75h6.5L18.25 8.5V19A1.75 1.75 0 0116.5 20.75h-9.5A1.75 1.75 0 015.25 19V5.5A1.75 1.75 0 017 3.75z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 3.75V8.5h4.75" />
        </svg>
      ),
      Power: ({ className = "w-7 h-7" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" d="M12 3.5v8" />
          <path strokeLinecap="round" d="M17.2 6.8a7.5 7.5 0 11-10.4 0" />
        </svg>
      ),
      Copy: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <rect x="9" y="9" width="11" height="11" rx="2" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 15H4.75A1.75 1.75 0 013 13.25v-8.5A1.75 1.75 0 014.75 3h8.5A1.75 1.75 0 0115 4.75V5" />
        </svg>
      ),
      Check: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
        </svg>
      ),
      QrCode: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.2" />
          <rect x="14" y="3.5" width="6.5" height="6.5" rx="1.2" />
          <rect x="3.5" y="14" width="6.5" height="6.5" rx="1.2" />
          <path strokeLinecap="round" d="M14 14h2.5v2.5H14zM19 14h1.5M14 19h2.5M19 17.5V20.5h-1.5" />
        </svg>
      ),
      Settings: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
          <circle cx="9" cy="6" r="2" fill="#12141A" />
          <circle cx="15" cy="12" r="2" fill="#12141A" />
          <circle cx="10" cy="18" r="2" fill="#12141A" />
        </svg>
      ),
      Terminal: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <rect x="3" y="4" width="18" height="16" rx="2.5" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 9.5l3 2.5-3 2.5M12.5 14.5h4" />
        </svg>
      ),
      Download: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v11m0 0l-4-4m4 4l4-4M4 17.5v1A2.5 2.5 0 006.5 21h11a2.5 2.5 0 002.5-2.5v-1" />
        </svg>
      ),
      Upload: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 15V4m0 0L8 8m4-4l4 4M4 17.5v1A2.5 2.5 0 006.5 21h11a2.5 2.5 0 002.5-2.5v-1" />
        </svg>
      ),
      Trash: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 7h15M9.5 7V4.75a.75.75 0 01.75-.75h3.5a.75.75 0 01.75.75V7m2 0l-.8 11.4a1.75 1.75 0 01-1.74 1.6H8.04a1.75 1.75 0 01-1.74-1.6L5.5 7" />
        </svg>
      ),
      Refresh: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 12a8 8 0 0113.86-5.46L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 01-13.86 5.46L4 15.5M4 20v-4.5h4.5" />
        </svg>
      ),
      ArrowUp: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.7}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 19V5m0 0l-5.5 5.5M12 5l5.5 5.5" />
        </svg>
      ),
      ChevronRight: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 6l6 6-6 6" />
        </svg>
      ),
      Laptop: ({ className = "w-5 h-5" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <rect x="4" y="5" width="16" height="11" rx="2" />
          <path strokeLinecap="round" d="M2 19h20" />
        </svg>
      ),
      Phone: ({ className = "w-5 h-5" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
          <path strokeLinecap="round" d="M11 18h2" />
        </svg>
      ),
      Home: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 10.5L12 4l8 6.5V19a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 19v-8.5z" />
        </svg>
      ),
      Pin: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 14v7m-4-7h8l-1-6 1.5-2.5h-9L9 8l-1 6z" />
        </svg>
      ),
      Image: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
          <circle cx="8.5" cy="9.5" r="1.25" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 16.5l5-4.5 3.5 3 3-2.5 5 4" />
        </svg>
      ),
      Camera: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 8.5A2.5 2.5 0 016.5 6h1.6l1.3-2h5.2l1.3 2h1.6A2.5 2.5 0 0120 8.5v9A2.5 2.5 0 0117.5 20h-11A2.5 2.5 0 014 17.5v-9z" />
          <circle cx="12" cy="12.5" r="3.2" />
        </svg>
      ),
      Close: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
        </svg>
      ),
      Clipboard: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <rect x="6" y="4.5" width="12" height="16" rx="2" />
          <path strokeLinecap="round" d="M9.5 4.5V3.5A1.5 1.5 0 0111 2h2a1.5 1.5 0 011.5 1.5v1M9 10h6M9 14h4" />
        </svg>
      ),
      Pulse: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 12h4l2.5-6 4 12 2.5-6H21" />
        </svg>
      ),
      Grid: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
          <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
          <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
          <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
        </svg>
      ),
      List: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />
        </svg>
      ),
      Eye: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" />
          <circle cx="12" cy="12" r="2.75" />
        </svg>
      ),
      Play: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="currentColor" viewBox="0 0 24 24">
          <path d="M8 5.5v13l11-6.5-11-6.5z" />
        </svg>
      ),
      ChevronLeft: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 6l-6 6 6 6" />
        </svg>
      ),
      Swap: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M7 7h13m0 0l-3.5-3.5M20 7l-3.5 3.5M17 17H4m0 0l3.5-3.5M4 17l3.5 3.5" />
        </svg>
      ),
      FolderPlus: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 7.5A2.5 2.5 0 015.5 5h3.8a2 2 0 011.56.75l1.28 1.5a2 2 0 001.56.75H18.5A2.5 2.5 0 0121 10.5v6A2.5 2.5 0 0118.5 19h-13A2.5 2.5 0 013 16.5v-9z" />
          <path strokeLinecap="round" d="M12 11v4m-2-2h4" />
        </svg>
      ),
      Edit: ({ className = "w-4 h-4" }) => (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 20h4.5L19 9.5a2.1 2.1 0 00-3-3L5.5 17 4 20z" />
        </svg>
      )
    };

    const ShortcutIcon = ({ type }) => {
      if (type === 'download') return <Icons.Download className="w-3.5 h-3.5" />;
      if (type === 'desktop') return <Icons.Laptop className="w-3.5 h-3.5" />;
      if (type === 'document') return <Icons.File className="w-3.5 h-3.5" />;
      if (type === 'image') return <Icons.Image className="w-3.5 h-3.5" />;
      return <Icons.Home className="w-3.5 h-3.5" />;
    };

    function App() {
      const [status, setStatus] = useState(null);
      const [loading, setLoading] = useState(true);
      const [activeTab, setActiveTab] = useState('hub');
      const [copiedKey, setCopiedKey] = useState('');
      const [selectedIp, setSelectedIp] = useState('');
      const [qrModalOpen, setQrModalOpen] = useState(false);
      const [qrType, setQrType] = useState('web');
      const [logs, setLogs] = useState([]);
      const [files, setFiles] = useState([]);
      const [filesLoading, setFilesLoading] = useState(false);
      const [currentPath, setCurrentPath] = useState('DRIVES');
      const [parentPath, setParentPath] = useState(null);
      const [isDrivesView, setIsDrivesView] = useState(true);
      const [drivesList, setDrivesList] = useState([]);
      const [shortcutsList, setShortcutsList] = useState([]);
      const [activeFtpRoot, setActiveFtpRoot] = useState('');
      const [uploadState, setUploadState] = useState(null);
      const [selectedFiles, setSelectedFiles] = useState([]);
      const [viewMode, setViewMode] = useState('list');
      const [previewFile, setPreviewFile] = useState(null);
      const [peers, setPeers] = useState([]);
      const [isDragging, setIsDragging] = useState(false);
      const [toast, setToast] = useState(null);
      const xhrRef = useRef(null);
      const uploadCancelledRef = useRef(false);
      const settingsLoadedRef = useRef(false);
      const [showPassword, setShowPassword] = useState(false);
      const [showClientPass, setShowClientPass] = useState(false);
      const [loginForm, setLoginForm] = useState({ user: 'admin', password: '' });
      const [loginError, setLoginError] = useState('');
      // FTP Client Dual-Pane States (com.litesapp.ftpclient reference)
      const [clientForm, setClientForm] = useState({ name: '', protocol: 'ftp', host: '', port: 2121, user: 'anonymous', password: '', icon: 'laptop' });
      const [clientStatus, setClientStatus] = useState({ connected: false, host: null, port: null, protocol: 'ftp', user: null, currentDir: '/', transfer: null });
      const [clientProfiles, setClientProfiles] = useState([]);
      const [lastPeer, setLastPeer] = useState(() => {
        try {
          const raw = localStorage.getItem('matrixwifi_last_peer');
          return raw ? JSON.parse(raw) : null;
        } catch (_) {
          return null;
        }
      });
      const [clientConnecting, setClientConnecting] = useState(false);
      const [clientTransferBusy, setClientTransferBusy] = useState(false);
      const [remoteFiles, setRemoteFiles] = useState([]);
      const [remoteDir, setRemoteDir] = useState('/');
      const [remoteParent, setRemoteParent] = useState(null);
      const [remoteLoading, setRemoteLoading] = useState(false);
      const [remoteSelected, setRemoteSelected] = useState([]);
      const [showHiddenFiles, setShowHiddenFiles] = useState(false);
      const [clientLocalFiles, setClientLocalFiles] = useState([]);
      const [clientLocalDir, setClientLocalDir] = useState('DRIVES');
      const [clientLocalParent, setClientLocalParent] = useState(null);
      const [clientLocalDrivesView, setClientLocalDrivesView] = useState(true);
      const [clientLocalLoading, setClientLocalLoading] = useState(false);
      const [clientLocalSelected, setClientLocalSelected] = useState([]);
      const [clientPaneView, setClientPaneView] = useState('split');
      const [qrScanOpen, setQrScanOpen] = useState(false);
      const [qrScanStatus, setQrScanStatus] = useState('idle');
      const [qrScanError, setQrScanError] = useState('');
      const [qrScanAutoConnect, setQrScanAutoConnect] = useState(true);
      const [qrManualInput, setQrManualInput] = useState('');
      const [sharedQueueCount, setSharedQueueCount] = useState(0);
      const [sharedQueueDir, setSharedQueueDir] = useState('');
      const [remoteStandbyHint, setRemoteStandbyHint] = useState(null);
      const sharedQueueDirRef = useRef('');
      const [clipboardItems, setClipboardItems] = useState([]);
      const [clipboardInput, setClipboardInput] = useState('');
      const [clipboardSending, setClipboardSending] = useState(false);
      const [clipboardCopiedId, setClipboardCopiedId] = useState('');
      const [diagOpen, setDiagOpen] = useState(false);
      const [diagLoading, setDiagLoading] = useState(false);
      const [diagReport, setDiagReport] = useState(null);
      const [settings, setSettings] = useState({
        port: 2121,
        user: 'admin',
        password: '',
        anonymous: true,
        readOnly: false,
        rootDir: ''
      });

      const logContainerRef = useRef(null);
      const qrVideoRef = useRef(null);
      const qrCanvasRef = useRef(null);
      const qrStreamRef = useRef(null);
      const qrScanTimerRef = useRef(null);
      const qrFileInputRef = useRef(null);

      const showToast = (message, tone = 'info') => {
        setToast({ message, tone, id: Date.now() });
        setTimeout(() => {
          setToast(prev => (prev && Date.now() - prev.id >= 2900 ? null : prev));
        }, 3000);
      };

      const fetchStatus = async () => {
        try {
          const res = await fetch('/api/status');
          const data = await res.json();
          setStatus(data);
          if (data.rootDir) setActiveFtpRoot(data.rootDir);
          if (data.ips && data.ips.length > 0) {
            setSelectedIp(prev => {
              if (prev && data.ips.some(i => i.address === prev)) return prev;
              return data.ips[0].address;
            });
          } else {
            setSelectedIp('');
          }
          if (!settingsLoadedRef.current && !data.authRequired) {
            settingsLoadedRef.current = true;
            setSettings({
              port: data.port,
              user: data.user || 'admin',
              password: '',
              anonymous: Boolean(data.anonymous),
              readOnly: Boolean(data.readOnly),
              rootDir: data.rootDir || ''
            });
          }
          setLoading(false);
          try {
            const pRes = await fetch('/api/peers');
            if (pRes.ok) {
              const pData = await pRes.json();
              if (Array.isArray(pData.peers)) setPeers(pData.peers);
            }
          } catch (_) {}
        } catch (err) {
          console.error('Failed to fetch status:', err);
          setLoading(false);
        }
      };

      const fetchFiles = async (targetDir) => {
        setFilesLoading(true);
        setSelectedFiles([]);
        try {
          const dir = targetDir !== undefined ? targetDir : currentPath;
          const q = dir && dir !== 'DRIVES' ? `?path=${encodeURIComponent(dir)}` : '';
          const res = await fetch(`/api/files${q}`);
          const data = await res.json();
          if (data.files) {
            setFiles(data.files);
            setCurrentPath(data.currentDir);
            setParentPath(data.parentDir);
            setIsDrivesView(Boolean(data.isDrivesView));
            if (data.drives) setDrivesList(data.drives);
            if (data.shortcuts) setShortcutsList(data.shortcuts);
            if (data.ftpRoot) setActiveFtpRoot(data.ftpRoot);
          }
        } catch (err) {
          showToast('Unable to read directory contents.', 'error');
        } finally {
          setFilesLoading(false);
        }
      };

      const setAsFtpRoot = async (dirToMount) => {
        if (!dirToMount || dirToMount === 'DRIVES') return;
        try {
          const res = await fetch('/api/set-ftp-root', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rootDir: dirToMount })
          });
          const data = await res.json();
          if (data.success) {
            setActiveFtpRoot(data.rootDir);
            showToast(`Default folder pinned: ${data.rootDir}`, 'success');
            fetchStatus();
          } else {
            showToast(data.error || 'Could not update folder.', 'error');
          }
        } catch (e) {
          showToast(e.message, 'error');
        }
      };

      const loadSharedGalleryQueue = async () => {
        try {
          const res = await fetch('/api/shared-queue');
          if (!res.ok) return;
          const data = await res.json();
          if (data.files && data.files.length > 0 && data.dir) {
            sharedQueueDirRef.current = data.dir;
            setSharedQueueDir(data.dir);
            setSharedQueueCount(data.files.length);
            setClientLocalFiles(data.files);
            setClientLocalDir(data.dir);
            setClientLocalParent('DRIVES');
            setClientLocalDrivesView(false);
            setClientLocalSelected(data.files.map((f) => f.path));
            setActiveTab('client');
            showToast(`${data.files.length} shared file(s) ready to upload in FTP Client`, 'success');
          }
        } catch (_) {}
      };

      const clearSharedGalleryQueue = async () => {
        try {
          await fetch('/api/shared-queue', { method: 'DELETE' });
        } catch (_) {}
        sharedQueueDirRef.current = '';
        setSharedQueueCount(0);
        setSharedQueueDir('');
        setClientLocalSelected([]);
        fetchClientLocalFiles(shortcutsList[0]?.path || 'DRIVES');
      };

      useEffect(() => {
        window.__onMatrixSharedIntent = () => {
          loadSharedGalleryQueue();
        };

        const searchParams = new URLSearchParams(window.location.search || '');
        const initialTab = searchParams.get('tab');
        if (initialTab && ['hub', 'client', 'files', 'settings', 'logs'].includes(initialTab)) {
          setActiveTab(initialTab);
        }
        if (searchParams.get('shared') === '1') {
          loadSharedGalleryQueue();
        }

        fetchStatus();
        fetchClipboard();
        const statusTimer = setInterval(fetchStatus, 5000);
        const sse = new EventSource('/api/events');

        sse.addEventListener('status', (e) => {
          const data = JSON.parse(e.data);
          setStatus(prev => prev ? ({ ...prev, isRunning: data.running }) : null);
        });

        sse.addEventListener('clipboard', (e) => {
          try {
            const data = JSON.parse(e.data);
            if (Array.isArray(data.items)) setClipboardItems(data.items);
          } catch (_) {}
        });

        sse.addEventListener('peers', (e) => {
          try {
            const data = JSON.parse(e.data);
            if (Array.isArray(data.peers)) setPeers(data.peers);
          } catch (_) {}
        });

        sse.addEventListener('log', (e) => {
          const data = JSON.parse(e.data);
          setLogs(prev => [...prev.slice(-99), data]);
        });

        sse.addEventListener('stats', (e) => {
          const data = JSON.parse(e.data);
          setStatus(prev => prev ? ({ ...prev, bytesDownloaded: data.downloaded, bytesUploaded: data.uploaded }) : null);
        });

        sse.addEventListener('client:connected', () => fetchStatus());
        sse.addEventListener('client:disconnected', () => fetchStatus());

        return () => {
          clearInterval(statusTimer);
          sse.close();
        };
      }, []);

      useEffect(() => {
        if (logContainerRef.current) {
          logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
        }
      }, [logs]);

      useEffect(() => {
        if (activeTab === 'files') {
          fetchFiles();
        }
        if (activeTab === 'client') {
          loadClientWorkspace();
        }
      }, [activeTab]);

      useEffect(() => {
        if (!clientTransferBusy) return;
        const pollStatus = async () => {
          try {
            const res = await fetch('/api/client/status');
            if (res.ok) {
              const s = await res.json();
              setClientStatus(s);
            }
          } catch (_) {}
        };
        pollStatus();
        const t = setInterval(pollStatus, 300);
        return () => clearInterval(t);
      }, [clientTransferBusy]);

      const loadClientWorkspace = async () => {
        try {
          const [pRes, sRes] = await Promise.all([
            fetch('/api/client/profiles'),
            fetch('/api/client/status')
          ]);
          if (pRes.ok) {
            const pd = await pRes.json();
            if (Array.isArray(pd.profiles)) setClientProfiles(pd.profiles);
          }
          if (sRes.ok) {
            const sd = await sRes.json();
            setClientStatus(sd);
            if (sd.connected) {
              fetchRemoteFiles(sd.currentDir || '/');
            }
          }
        } catch (_) {}
        if (!sharedQueueDirRef.current) {
          fetchClientLocalFiles(clientLocalDir === 'DRIVES' && shortcutsList[0]?.path ? shortcutsList[0].path : clientLocalDir);
        }
      };

      const fetchClientLocalFiles = async (targetDir) => {
        setClientLocalLoading(true);
        setClientLocalSelected([]);
        try {
          const dir = targetDir !== undefined ? targetDir : clientLocalDir;
          const q = dir && dir !== 'DRIVES' ? `?path=${encodeURIComponent(dir)}` : '';
          const res = await fetch(`/api/files${q}`);
          const data = await res.json();
          if (data.files) {
            setClientLocalFiles(data.files);
            setClientLocalDir(data.currentDir);
            setClientLocalParent(data.parentDir);
            setClientLocalDrivesView(Boolean(data.isDrivesView));
            if (data.drives) setDrivesList(data.drives);
            if (data.shortcuts) setShortcutsList(data.shortcuts);
          }
        } catch (_) {
        } finally {
          setClientLocalLoading(false);
        }
      };

      const fetchRemoteFiles = async (targetDir) => {
        setRemoteLoading(true);
        setRemoteSelected([]);
        try {
          const dir = targetDir !== undefined ? targetDir : remoteDir;
          const res = await fetch(`/api/client/list?path=${encodeURIComponent(dir || '/')}`);
          const data = await res.json();
          if (res.ok && data.success) {
            setRemoteFiles(data.files || []);
            setRemoteDir(data.currentDir || '/');
            setRemoteParent(data.parentDir);
          } else {
            showToast(data.error || 'Could not list remote folder', 'error');
          }
        } catch (err) {
          showToast('Remote list failed: ' + err.message, 'error');
        } finally {
          setRemoteLoading(false);
        }
      };

      const connectFtpClient = async (overrideCfg) => {
        const cfg = overrideCfg || clientForm;
        if (!cfg.host?.trim()) {
          showToast('Enter remote host IP address', 'error');
          return;
        }
        setRemoteStandbyHint(null);
        setClientConnecting(true);
        try {
          const res = await fetch('/api/client/connect', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cfg)
          });
          const data = await res.json();
          if (res.ok && data.success) {
            setClientStatus(data.status);
            if (data.resolvedPort) {
              setClientForm(prev => ({ ...prev, port: data.resolvedPort }));
            }
            const usedPort = data.resolvedPort || cfg.port;
            const remembered = {
              name: cfg.name || cfg.host,
              protocol: cfg.protocol || 'ftp',
              host: cfg.host,
              port: parseInt(usedPort, 10) || 2121,
              user: cfg.user || 'anonymous',
              password: cfg.password || '',
              icon: cfg.icon || (/iphone|ipad|android|phone|pixel|galaxy/i.test(cfg.name || '') ? 'phone' : 'laptop'),
              connectedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            };
            setLastPeer(remembered);
            try { localStorage.setItem('matrixwifi_last_peer', JSON.stringify(remembered)); } catch (_) {}
            showToast(`Connected to ${cfg.host}:${usedPort}`, 'success');
            fetchRemoteFiles(cfg.initialDir || '/');
          } else {
            if (data.code === 'REMOTE_STANDBY') {
              setRemoteStandbyHint({
                host: data.host || cfg.host,
                webPort: data.webPort || 8080,
                port: data.port || cfg.port || 2121,
                canRemoteStart: Boolean(data.canRemoteStart),
                cfg
              });
            }
            showToast(data.error || 'Failed to connect', 'error');
          }
        } catch (err) {
          showToast('Connection failed: ' + err.message, 'error');
        } finally {
          setClientConnecting(false);
        }
      };

      const startRemoteAndConnect = async () => {
        if (!remoteStandbyHint) return;
        const { host, webPort, port, cfg } = remoteStandbyHint;
        setClientConnecting(true);
        try {
          const res = await fetch('/api/client/start-remote', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ host, webPort })
          });
          const data = await res.json();
          if (!res.ok || !data.success) {
            showToast(data.error || 'Could not start phone server remotely. Tap Start server on your phone.', 'error');
            setClientConnecting(false);
            return;
          }
          const finalCfg = { ...cfg, port: data.status?.port || port || 2121 };
          setClientForm(finalCfg);
          setRemoteStandbyHint(null);
          await connectFtpClient(finalCfg);
        } catch (err) {
          showToast('Remote start failed: ' + err.message, 'error');
          setClientConnecting(false);
        }
      };

      const stopQrCamera = () => {
        if (qrScanTimerRef.current) {
          clearInterval(qrScanTimerRef.current);
          qrScanTimerRef.current = null;
        }
        if (qrStreamRef.current) {
          try {
            qrStreamRef.current.getTracks().forEach(t => t.stop());
          } catch (_) {}
          qrStreamRef.current = null;
        }
        if (qrVideoRef.current) {
          try { qrVideoRef.current.srcObject = null; } catch (_) {}
        }
      };

      const parseFtpQrPayload = (raw) => {
        const text = (raw || '').trim();
        if (!text) return null;

        // 1. JSON payload support: {"host":"...","ip":"...","port":2121,...} or {"url":"ftp://..."}
        if (text.startsWith('{') && text.endsWith('}')) {
          try {
            const obj = JSON.parse(text);
            if (obj && typeof obj.url === 'string') {
              const nested = parseFtpQrPayload(obj.url);
              if (nested) return nested;
            }
            const jsonHost = obj?.host || obj?.ip || obj?.address || obj?.server;
            if (jsonHost) {
              return {
                name: obj.name || `QR ${jsonHost}`,
                protocol: String(obj.protocol || 'ftp').toLowerCase() === 'ftps' ? 'ftps' : 'ftp',
                host: String(jsonHost).trim(),
                port: parseInt(obj.port, 10) || 2121,
                user: obj.user || obj.username || 'anonymous',
                password: obj.password || obj.pass || '',
                initialDir: obj.path || obj.initialDir || '/'
              };
            }
          } catch (_) {}
        }

        // 2. Extract URL anywhere inside text (handles "FTP URL: ftp://..." or multiline QR payloads)
        const embeddedUrl = text.match(/\b((?:ftps?|https?):\/\/[^\s"'<>]+)/i);
        if (embeddedUrl) {
          try {
            const parsed = new URL(embeddedUrl[1]);
            const scheme = parsed.protocol.replace(':', '').toLowerCase();
            if (parsed.hostname) {
              const isWebQr = scheme === 'http' || scheme === 'https';
              const protocol = scheme === 'ftps' ? 'ftps' : 'ftp';
              const webPort = isWebQr ? (parseInt(parsed.port, 10) || (scheme === 'https' ? 443 : 8080)) : undefined;
              const port = isWebQr ? 2121 : (parseInt(parsed.port, 10) || 2121);
              const user = parsed.username ? decodeURIComponent(parsed.username) : 'anonymous';
              const password = parsed.password ? decodeURIComponent(parsed.password) : '';
              const cleanPath = parsed.pathname && parsed.pathname !== '/' ? decodeURIComponent(parsed.pathname) : '/';

              return {
                name: `QR ${parsed.hostname}`,
                protocol,
                host: parsed.hostname,
                port,
                webPort,
                user,
                password,
                initialDir: isWebQr ? '/' : cleanPath,
                fromWebQr: isWebQr
              };
            }
          } catch (_) {}
        }

        // 3. Multiline key-value format ("Host: 192.168.x.x\nPort: 2221\nUser: ...")
        const hostMatch = text.match(/(?:host|ip|server|address)\s*[:=]\s*([a-zA-Z0-9._-]+)/i);
        if (hostMatch) {
          const portMatch = text.match(/port\s*[:=]\s*(\d{2,5})/i);
          const userMatch = text.match(/(?:user|username)\s*[:=]\s*([^\s]+)/i);
          const passMatch = text.match(/(?:pass|password)\s*[:=]\s*([^\s]+)/i);
          return {
            name: `QR ${hostMatch[1]}`,
            protocol: 'ftp',
            host: hostMatch[1].trim(),
            port: portMatch ? (parseInt(portMatch[1], 10) || 2121) : 2121,
            user: userMatch ? userMatch[1].trim() : 'anonymous',
            password: passMatch ? passMatch[1] : '',
            initialDir: '/'
          };
        }

        // 4. Bare IP / host:port (requires IPv4, localhost, or dotted domain)
        const bare = text.match(/^(localhost|\d{1,3}(?:\.\d{1,3}){3}|[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+)(?::(\d{2,5}))?(?:\/(.*))?$/i);
        if (bare) {
          return {
            name: `QR ${bare[1]}`,
            protocol: 'ftp',
            host: bare[1],
            port: bare[2] ? (parseInt(bare[2], 10) || 2121) : 2121,
            user: 'anonymous',
            password: '',
            initialDir: bare[3] ? `/${bare[3]}` : '/'
          };
        }

        return null;
      };

      const handleQrDecodedText = async (rawText) => {
        const parsed = parseFtpQrPayload(rawText);
        if (!parsed) {
          setQrScanError(`Unrecognized QR content: "${String(rawText).slice(0, 60)}"`);
          return false;
        }
        stopQrCamera();
        setQrScanOpen(false);
        setQrScanStatus('idle');
        setQrScanError('');
        setQrManualInput('');

        let resolvedPort = parsed.port;
        let resolvedUser = parsed.user;
        if (parsed.fromWebQr) {
          try {
            const probeRes = await fetch(`/api/client/probe?host=${encodeURIComponent(parsed.host)}&webPort=${parsed.webPort || 8080}`);
            if (probeRes.ok) {
              const pData = await probeRes.json();
              if (pData.found && pData.port) {
                resolvedPort = pData.port;
              }
            }
          } catch (_) {}
        }

        const nextForm = {
          name: parsed.name,
          protocol: parsed.protocol,
          host: parsed.host,
          port: resolvedPort,
          user: resolvedUser,
          password: parsed.password
        };
        setClientForm(nextForm);

        if (parsed.fromWebQr) {
          showToast(`Detected Phone web QR — targeting FTP ${parsed.host}:${resolvedPort}`, 'info');
        } else {
          showToast(`Scanned ${parsed.protocol.toUpperCase()} QR: ${parsed.host}:${resolvedPort}`, 'success');
        }

        if (qrScanAutoConnect) {
          connectFtpClient({ ...nextForm, webPort: parsed.webPort, initialDir: parsed.initialDir });
        }
        return true;
      };

      const decodeRawCanvasPass = async (canvas) => {
        if (typeof window.BarcodeDetector === 'function') {
          try {
            const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
            const codes = await detector.detect(canvas);
            if (codes && codes.length > 0 && codes[0].rawValue) {
              return codes[0].rawValue;
            }
          } catch (_) {}
        }
        if (typeof window.jsQR === 'function') {
          try {
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = window.jsQR(imgData.data, canvas.width, canvas.height, {
              inversionAttempts: 'attemptBoth'
            });
            if (code && code.data) return code.data;
          } catch (_) {}
        }
        return null;
      };

      const decodeQrFromCanvas = async (canvas) => {
        if (!canvas || !canvas.width || !canvas.height) return null;
        const direct = await decodeRawCanvasPass(canvas);
        if (direct) return direct;

        // Retry center 60% crop (helps when holding phone at a distance from laptop webcam)
        const minSide = Math.min(canvas.width, canvas.height);
        if (minSide >= 260 && typeof window.jsQR === 'function') {
          try {
            const cropSize = Math.round(minSide * 0.6);
            const sx = Math.round((canvas.width - cropSize) / 2);
            const sy = Math.round((canvas.height - cropSize) / 2);
            const cropCanvas = document.createElement('canvas');
            cropCanvas.width = cropSize;
            cropCanvas.height = cropSize;
            const cctx = cropCanvas.getContext('2d', { willReadFrequently: true });
            cctx.drawImage(canvas, sx, sy, cropSize, cropSize, 0, 0, cropSize, cropSize);
            const cropped = await decodeRawCanvasPass(cropCanvas);
            if (cropped) return cropped;

            // Retry horizontally un-mirrored pass (some laptop webcams hardware-mirror frames)
            cctx.save();
            cctx.translate(cropSize, 0);
            cctx.scale(-1, 1);
            cctx.drawImage(canvas, sx, sy, cropSize, cropSize, 0, 0, cropSize, cropSize);
            cctx.restore();
            const unmirrored = await decodeRawCanvasPass(cropCanvas);
            if (unmirrored) return unmirrored;
          } catch (_) {}
        }
        return null;
      };

      const decodeQrFile = (file) => {
        if (!file) return;
        setQrScanError('');
        setQrScanStatus('decoding');

        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = async () => {
          try {
            const maxDim = 1200;
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
            const w = Math.max(1, Math.round(img.width * scale));
            const h = Math.max(1, Math.round(img.height * scale));
            const canvas = qrCanvasRef.current || document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(img, 0, 0, w, h);

            const raw = await decodeQrFromCanvas(canvas);
            if (raw) {
              handleQrDecodedText(raw);
            } else {
              setQrScanStatus('camera_unavailable');
              setQrScanError('No QR code detected in that photo. Move closer or brighten the screen and try again.');
            }
          } catch (err) {
            setQrScanStatus('camera_unavailable');
            setQrScanError('Could not read QR image: ' + err.message);
          } finally {
            URL.revokeObjectURL(url);
          }
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          setQrScanStatus('camera_unavailable');
          setQrScanError('Invalid image selected.');
        };
        img.src = url;
      };

      const handleQrFileChange = (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        decodeQrFile(file);
      };

      const handleQrPaste = (e) => {
        const items = e.clipboardData?.items;
        if (items) {
          for (let i = 0; i < items.length; i++) {
            if (items[i].type.startsWith('image/')) {
              const file = items[i].getAsFile();
              if (file) {
                e.preventDefault();
                decodeQrFile(file);
                return;
              }
            }
          }
        }
      };

      useEffect(() => {
        if (!qrScanOpen || activeTab !== 'client') {
          stopQrCamera();
          return;
        }

        const onWindowPaste = (e) => handleQrPaste(e);
        window.addEventListener('paste', onWindowPaste);

        let cancelled = false;
        const startLiveCamera = async () => {
          setQrScanError('');
          if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            setQrScanStatus('camera_unavailable');
            return;
          }
          setQrScanStatus('starting');
          try {
            let stream;
            try {
              stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
                audio: false
              });
            } catch (_) {
              stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
            }
            if (cancelled) {
              stream.getTracks().forEach(t => t.stop());
              return;
            }
            qrStreamRef.current = stream;
            const video = qrVideoRef.current;
            if (video) {
              video.srcObject = stream;
              await video.play().catch(() => {});
            }
            setQrScanStatus('scanning');

            let busyFrame = false;
            qrScanTimerRef.current = setInterval(async () => {
              if (busyFrame || cancelled) return;
              const v = qrVideoRef.current;
              const c = qrCanvasRef.current;
              if (!v || !c || v.readyState < 2 || !v.videoWidth) return;
              busyFrame = true;
              try {
                const maxSide = 720;
                const scale = Math.min(1, maxSide / Math.max(v.videoWidth, v.videoHeight));
                c.width = Math.round(v.videoWidth * scale);
                c.height = Math.round(v.videoHeight * scale);
                const ctx = c.getContext('2d', { willReadFrequently: true });
                ctx.drawImage(v, 0, 0, c.width, c.height);
                const raw = await decodeQrFromCanvas(c);
                if (raw && !cancelled) {
                  handleQrDecodedText(raw);
                }
              } finally {
                busyFrame = false;
              }
            }, 240);
          } catch (err) {
            if (!cancelled) {
              setQrScanStatus('camera_unavailable');
              setQrScanError(
                window.isSecureContext
                  ? `Camera unavailable (${err.message}). Use Take / Pick QR Photo below.`
                  : 'Live camera needs HTTPS or Android App; tap Take QR Photo below to scan over Wi-Fi.'
              );
            }
          }
        };

        const t = setTimeout(startLiveCamera, 60);
        return () => {
          cancelled = true;
          clearTimeout(t);
          window.removeEventListener('paste', onWindowPaste);
          stopQrCamera();
        };
      }, [qrScanOpen, activeTab]);

      const refreshPeers = async (showNotice = false) => {
        try {
          const res = await fetch('/api/peers?refresh=1');
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data.peers)) setPeers(data.peers);
            if (showNotice) {
              showToast(
                data.peers?.length ? `Found ${data.peers.length} nearby device(s)` : 'Scanning Wi-Fi for nearby MatrixWifi devices...',
                'info'
              );
            }
          }
        } catch (_) {}
      };

      const isDesktopLocalHost = Boolean(status?.isLocal && status?.platform && status.platform !== 'android' && status.platform !== 'ios');
      const nativeExplorerLabel = status?.platform === 'darwin' ? 'Open in Finder' : 'Open in File Explorer';

      const openInNativeExplorer = async (mode = 'self') => {
        try {
          const payload = mode === 'remote'
            ? {
                target: 'remote',
                host: clientStatus.host || clientForm.host,
                port: clientStatus.port || clientForm.port,
                user: clientStatus.user || clientForm.user,
                password: clientForm.password
              }
            : { target: 'self' };
          const res = await fetch('/api/open-explorer', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          const data = await res.json();
          if (res.ok && data.success) {
            showToast(`Launching ${status?.platform === 'darwin' ? 'Finder' : 'File Explorer'} (${data.url})`, 'success');
            if (mode === 'self') fetchStatus();
          } else {
            showToast(data.error || 'Could not launch File Explorer', 'error');
          }
        } catch (err) {
          showToast(err.message || 'Could not launch File Explorer', 'error');
        }
      };

      const renderDeviceIcon = (iconType, nameHint = '', className = 'w-4 h-4') => {
        const resolved = iconType || (/iphone|ipad|ios|android|phone|pixel|galaxy|redmi|oneplus/i.test(nameHint) ? 'phone' : 'laptop');
        if (resolved === 'phone' || resolved === 'android' || resolved === 'ios') {
          return <Icons.Phone className={className} />;
        }
        if (resolved === 'server') {
          return <Icons.Drive className={className} />;
        }
        return <Icons.Laptop className={className} />;
      };

      const disconnectFtpClient = async () => {
        try {
          const res = await fetch('/api/client/disconnect', { method: 'POST' });
          const data = await res.json();
          setClientStatus(data.status || { connected: false });
          setRemoteFiles([]);
          setRemoteSelected([]);
          showToast('Disconnected from remote server', 'info');
        } catch (_) {}
      };

      const saveClientProfile = async () => {
        if (!clientForm.host?.trim()) {
          showToast('Enter host IP before saving profile', 'error');
          return;
        }
        try {
          const res = await fetch('/api/client/profiles', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(clientForm)
          });
          const data = await res.json();
          if (data.success) {
            setClientProfiles(data.profiles || []);
            showToast('Server profile saved locally', 'success');
          }
        } catch (err) {
          showToast('Could not save profile: ' + err.message, 'error');
        }
      };

      const deleteClientProfile = async (id) => {
        try {
          const res = await fetch(`/api/client/profiles?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
          const data = await res.json();
          if (data.success) {
            setClientProfiles(data.profiles || []);
            showToast('Profile removed', 'info');
          }
        } catch (_) {}
      };

      const createRemoteFolder = async () => {
        const name = prompt('New folder name on remote server:');
        if (!name || !name.trim()) return;
        const target = remoteDir === '/' ? `/${name.trim()}` : `${remoteDir}/${name.trim()}`;
        try {
          const res = await fetch('/api/client/mkdir', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: target })
          });
          const data = await res.json();
          if (res.ok && data.success) {
            showToast(`Created folder ${name.trim()}`, 'success');
            fetchRemoteFiles(remoteDir);
          } else {
            showToast(data.error || 'Could not create folder', 'error');
          }
        } catch (err) {
          showToast(err.message, 'error');
        }
      };

      const renameRemoteItem = async (file) => {
        const newName = prompt('Rename remote item to:', file.name);
        if (!newName || !newName.trim() || newName.trim() === file.name) return;
        const parent = file.path.substring(0, file.path.lastIndexOf('/')) || '/';
        const newPath = parent === '/' ? `/${newName.trim()}` : `${parent}/${newName.trim()}`;
        try {
          const res = await fetch('/api/client/rename', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ oldPath: file.path, newPath })
          });
          const data = await res.json();
          if (res.ok && data.success) {
            showToast(`Renamed to ${newName.trim()}`, 'success');
            fetchRemoteFiles(remoteDir);
          } else {
            showToast(data.error || 'Rename failed', 'error');
          }
        } catch (err) {
          showToast(err.message, 'error');
        }
      };

      const deleteRemoteItem = async (file) => {
        if (!confirm(`Delete remote ${file.isDirectory ? 'folder' : 'file'} "${file.name}"?`)) return;
        try {
          const res = await fetch('/api/client/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: file.path, isDirectory: Boolean(file.isDirectory) })
          });
          const data = await res.json();
          if (res.ok && data.success) {
            showToast(`Deleted ${file.name}`, 'success');
            fetchRemoteFiles(remoteDir);
          } else {
            showToast(data.error || 'Delete failed', 'error');
          }
        } catch (err) {
          showToast(err.message, 'error');
        }
      };

      const transferSelectedClientFiles = async (direction) => {
        if (direction === 'download') {
          if (!remoteSelected.length) return;
          if (!clientLocalDir || clientLocalDir === 'DRIVES') {
            showToast('Open a destination folder in the Local pane first', 'error');
            return;
          }
        } else {
          if (!clientLocalSelected.length) return;
          if (!clientStatus.connected) {
            showToast('Connect to a remote FTP server first', 'error');
            return;
          }
        }

        const items = direction === 'download'
          ? remoteSelected.map(p => {
              const entry = visibleRemoteFiles.find(f => f.path === p);
              return { path: p, isDirectory: Boolean(entry?.isDirectory) };
            })
          : clientLocalSelected;
        const targetDir = direction === 'download' ? clientLocalDir : remoteDir;
        setClientTransferBusy(true);
        try {
          const res = await fetch('/api/client/transfer', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ direction, items, targetDir })
          });
          const data = await res.json();
          if (res.ok && data.success) {
            const transferredCount = data.filesTransferred ?? data.count ?? items.length;
            showToast(
              direction === 'download'
                ? `Saved ${transferredCount} file(s) to local folder`
                : `Uploaded ${transferredCount} file(s) to remote server`,
              'success'
            );
            if (direction === 'download') {
              setRemoteSelected([]);
              fetchClientLocalFiles(clientLocalDir);
            } else {
              setClientLocalSelected([]);
              fetchRemoteFiles(remoteDir);
            }
          } else {
            showToast(data.error || 'Transfer failed', 'error');
          }
        } catch (err) {
          showToast('Transfer error: ' + err.message, 'error');
        } finally {
          setClientTransferBusy(false);
          setClientStatus(prev => ({ ...prev, transfer: null }));
        }
      };

      const deleteSelectedClientLocal = async () => {
        if (!clientLocalSelected.length) return;
        if (!confirm(`Delete ${clientLocalSelected.length} selected local item(s) (including folders)?`)) return;
        try {
          const res = await fetch('/api/delete-batch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ paths: clientLocalSelected })
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok && data.success) {
            showToast(`Deleted ${data.count ?? clientLocalSelected.length} local item(s)`, 'success');
            setClientLocalSelected([]);
            fetchClientLocalFiles(clientLocalDir);
          } else {
            showToast(data.error || 'Batch delete failed', 'error');
          }
        } catch (err) {
          showToast('Delete error: ' + err.message, 'error');
        }
      };

      const deleteSelectedClientRemote = async () => {
        if (!remoteSelected.length) return;
        if (!confirm(`Delete ${remoteSelected.length} selected remote item(s) (including folders)?`)) return;
        const items = remoteSelected.map(p => {
          const entry = visibleRemoteFiles.find(f => f.path === p);
          return { path: p, isDirectory: Boolean(entry?.isDirectory) };
        });
        try {
          const res = await fetch('/api/client/delete-batch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items })
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok && data.success) {
            showToast(`Deleted ${data.count ?? items.length} remote item(s)`, 'success');
            setRemoteSelected([]);
            fetchRemoteFiles(remoteDir);
          } else {
            showToast(data.error || 'Remote batch delete failed', 'error');
          }
        } catch (err) {
          showToast('Remote delete error: ' + err.message, 'error');
        }
      };

      const toggleServer = async () => {
        if (!status) return;
        const endpoint = status.isRunning ? '/api/stop' : '/api/start';
        try {
          const res = await fetch(endpoint, { method: 'POST' });
          const data = await res.json();
          if (data.status) {
            setStatus(data.status);
            showToast(data.status.isRunning ? 'Server started and listening' : 'Server stopped', 'success');
          }
        } catch (err) {
          showToast('Error toggling server: ' + err.message, 'error');
        }
      };

      const handleRemoteLogin = async (e) => {
        e.preventDefault();
        setLoginError('');
        try {
          const res = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(loginForm)
          });
          const data = await res.json();
          if (res.ok && data.success) {
            setLoginForm(prev => ({ ...prev, password: '' }));
            showToast('Signed in successfully', 'success');
            settingsLoadedRef.current = false;
            await fetchStatus();
            if (activeTab === 'files') fetchFiles();
          } else {
            setLoginError(data.error || 'Incorrect username or password');
          }
        } catch (err) {
          setLoginError('Unable to sign in: ' + err.message);
        }
      };

      const saveSettings = async (e) => {
        e.preventDefault();
        if (!settings.anonymous && !settings.password && !status?.hasPassword) {
          showToast('Enter a password before disabling anonymous login', 'error');
          return;
        }
        try {
          const payload = {
            port: parseInt(settings.port, 10) || 2121,
            user: (settings.user || '').trim() || 'admin',
            anonymous: Boolean(settings.anonymous),
            readOnly: Boolean(settings.readOnly),
            rootDir: settings.rootDir || ''
          };
          if (settings.password && settings.password !== '••••••••') {
            payload.password = settings.password;
          }
          const res = await fetch('/api/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          const data = await res.json();
          if (data.success) {
            setSettings(prev => ({
              ...prev,
              port: data.status?.port ?? payload.port,
              user: data.status?.user ?? payload.user,
              anonymous: data.status?.anonymous ?? payload.anonymous,
              readOnly: data.status?.readOnly ?? payload.readOnly,
              rootDir: data.status?.rootDir ?? payload.rootDir,
              password: ''
            }));
            setShowPassword(false);
            if (data.status) setStatus(data.status);
            showToast(payload.password ? 'Login password & settings saved!' : 'Configuration saved and applied', 'success');
            fetchStatus();
          } else {
            showToast(data.error || 'Could not save configuration', 'error');
          }
        } catch (err) {
          showToast('Failed to save settings: ' + err.message, 'error');
        }
      };

      const copyText = (text, key) => {
        navigator.clipboard.writeText(text);
        setCopiedKey(key);
        showToast('Copied address to clipboard', 'success');
        setTimeout(() => setCopiedKey(''), 2000);
      };

      const uploadSinglePromise = (file, targetDir, batchInfo) => {
        return new Promise((resolve, reject) => {
          const startTime = Date.now();
          let lastTime = startTime;
          let lastLoaded = 0;
          let speedSamples = [];

          setUploadState({
            fileName: file.name,
            percent: 0,
            loaded: 0,
            total: file.size,
            speedStr: '0 B/s',
            etaStr: 'Calculating',
            destDir: targetDir || 'Default folder',
            batchIndex: batchInfo.index,
            batchTotal: batchInfo.total,
            overallLoaded: batchInfo.completedBytes,
            overallTotal: batchInfo.totalBytes,
            status: 'uploading',
            error: null
          });

          const xhr = new XMLHttpRequest();
          xhrRef.current = xhr;

          xhr.upload.onprogress = (event) => {
            if (event.lengthComputable) {
              const now = Date.now();
              const timeDiff = (now - lastTime) / 1000;

              let currentSpeed = 0;
              if (timeDiff >= 0.25) {
                const loadedDiff = event.loaded - lastLoaded;
                const instantSpeed = loadedDiff / timeDiff;
                speedSamples.push(instantSpeed);
                if (speedSamples.length > 5) speedSamples.shift();

                const avgSpeed = speedSamples.reduce((a, b) => a + b, 0) / speedSamples.length;
                lastTime = now;
                lastLoaded = event.loaded;
                currentSpeed = avgSpeed;
              } else if (speedSamples.length > 0) {
                currentSpeed = speedSamples[speedSamples.length - 1];
              } else {
                const totalElapsed = (now - startTime) / 1000;
                currentSpeed = totalElapsed > 0 ? event.loaded / totalElapsed : 0;
              }

              const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
              const remainingBytes = event.total - event.loaded;
              const etaSeconds = currentSpeed > 0 ? Math.round(remainingBytes / currentSpeed) : 0;
              const etaStr = etaSeconds > 60
                ? `${Math.floor(etaSeconds / 60)}m ${etaSeconds % 60}s left`
                : `${etaSeconds}s left`;

              setUploadState(prev => prev ? ({
                ...prev,
                percent,
                loaded: event.loaded,
                total: event.total,
                overallLoaded: batchInfo.completedBytes + event.loaded,
                speedStr: formatBytes(currentSpeed) + '/s',
                etaStr: percent >= 100 ? 'Finalizing' : etaStr
              }) : null);
            }
          };

          xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              resolve(file.size);
            } else {
              let errMsg = 'Upload failed';
              try {
                const res = JSON.parse(xhr.responseText);
                if (res.error) errMsg = res.error;
              } catch (err) {}
              reject(new Error(errMsg));
            }
          };

          xhr.onerror = () => reject(new Error('Connection interrupted during transfer.'));
          xhr.onabort = () => reject(new Error('ABORTED'));

          xhr.open('POST', `/api/upload?dir=${encodeURIComponent(targetDir)}&name=${encodeURIComponent(file.name)}`);
          xhr.send(file);
        });
      };

      const startUploadQueue = async (fileList, explicitDir) => {
        const queue = Array.from(fileList || []).filter(Boolean);
        if (queue.length === 0) return;

        const targetDir = explicitDir || ((currentPath && currentPath !== 'DRIVES') ? currentPath : (shortcutsList.find(s => s.name === 'Downloads')?.path || ''));
        const totalBytes = queue.reduce((sum, f) => sum + (f.size || 0), 0);
        let completedBytes = 0;
        uploadCancelledRef.current = false;

        for (let i = 0; i < queue.length; i++) {
          if (uploadCancelledRef.current) break;
          const file = queue[i];
          try {
            await uploadSinglePromise(file, targetDir, {
              index: i + 1,
              total: queue.length,
              completedBytes,
              totalBytes
            });
            completedBytes += (file.size || 0);
          } catch (err) {
            if (err.message === 'ABORTED' || uploadCancelledRef.current) {
              return;
            }
            setUploadState(prev => prev ? ({
              ...prev,
              status: 'error',
              error: `${file.name}: ${err.message}`
            }) : null);
            return;
          }
        }

        if (!uploadCancelledRef.current) {
          setUploadState(prev => prev ? ({
            ...prev,
            percent: 100,
            overallLoaded: totalBytes,
            speedStr: 'Complete',
            etaStr: queue.length > 1 ? `${queue.length} files done` : 'Done',
            status: 'completed'
          }) : null);
          fetchFiles(targetDir || currentPath);
          fetchStatus();
          showToast(queue.length > 1 ? `Uploaded ${queue.length} files` : `Uploaded ${queue[0].name}`, 'success');
          setTimeout(() => {
            setUploadState(null);
          }, 3200);
        }
      };

      const handleFileUpload = (e) => {
        const list = e.target.files;
        if (!list || list.length === 0) return;
        startUploadQueue(list);
        e.target.value = '';
      };

      const handleDrop = (e) => {
        e.preventDefault();
        setIsDragging(false);
        if (uploadState?.status === 'uploading') return;
        const list = e.dataTransfer?.files;
        if (list && list.length > 0) {
          startUploadQueue(list);
        }
      };

      const cancelUpload = () => {
        uploadCancelledRef.current = true;
        if (xhrRef.current) {
          xhrRef.current.abort();
          xhrRef.current = null;
        }
        setUploadState(null);
        showToast('Upload cancelled', 'info');
      };

      const selectableFiles = files.filter(f => !f.isDrive);
      const sumSelectedBytes = (items, selectedPaths) =>
        items.filter(f => !f.isDirectory && selectedPaths.includes(f.path)).reduce((acc, f) => acc + (Number(f.size) || 0), 0);
      const selectedFilesBytes = sumSelectedBytes(selectableFiles, selectedFiles);
      const clientLocalSelectable = clientLocalFiles.filter(f => !f.isDrive);
      const clientLocalSelectedBytes = sumSelectedBytes(clientLocalSelectable, clientLocalSelected);
      const visibleRemoteFiles = remoteFiles.filter(f => showHiddenFiles || !f.name.startsWith('.'));
      const isProtectedRemoteDrive = (f) => remoteDir === '/' && remoteParent === null && /^[A-Za-z]:?$/.test(f.name);
      const remoteSelectable = visibleRemoteFiles.filter(f => !isProtectedRemoteDrive(f));
      const remoteSelectedBytes = sumSelectedBytes(remoteSelectable, remoteSelected);

      const toggleFileSelection = (filePath) => {
        setSelectedFiles(prev =>
          prev.includes(filePath)
            ? prev.filter(p => p !== filePath)
            : [...prev, filePath]
        );
      };

      const toggleSelectAll = () => {
        if (selectableFiles.length === 0) return;
        if (selectedFiles.length === selectableFiles.length) {
          setSelectedFiles([]);
        } else {
          setSelectedFiles(selectableFiles.map(f => f.path));
        }
      };

      const triggerDownloadUrl = (filePath) => {
        const a = document.createElement('a');
        a.href = `/api/download?file=${encodeURIComponent(filePath)}`;
        a.download = '';
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      };

      const fetchClipboard = async () => {
        try {
          const res = await fetch('/api/clipboard');
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data.items)) setClipboardItems(data.items);
          }
        } catch (_) {}
      };

      const sendClipboardText = async (overrideText) => {
        const text = (overrideText !== undefined ? overrideText : clipboardInput).trim();
        if (!text) return;
        setClipboardSending(true);
        try {
          const sender = status?.isLocal ? 'This Device' : 'Browser Peer';
          const res = await fetch('/api/clipboard', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text, sender })
          });
          const data = await res.json();
          if (res.ok && data.success) {
            if (Array.isArray(data.items)) setClipboardItems(data.items);
            if (overrideText === undefined) setClipboardInput('');
            showToast('Sent to Wi-Fi Clipboard', 'success');
          } else {
            showToast(data.error || 'Could not send text', 'error');
          }
        } catch (err) {
          showToast(err.message || 'Clipboard sync failed', 'error');
        } finally {
          setClipboardSending(false);
        }
      };

      const pasteAndSendClipboard = async () => {
        try {
          if (!navigator.clipboard?.readText) {
            showToast('Paste directly into the box and click Send.', 'info');
            return;
          }
          const text = await navigator.clipboard.readText();
          if (!text || !text.trim()) {
            showToast('System clipboard is empty.', 'info');
            return;
          }
          setClipboardInput(text);
          await sendClipboardText(text);
        } catch (_) {
          showToast('Clipboard read blocked by browser — paste into the box manually.', 'info');
        }
      };

      const clearClipboard = async () => {
        try {
          await fetch('/api/clipboard', { method: 'DELETE' });
          setClipboardItems([]);
          showToast('Wi-Fi clipboard cleared', 'info');
        } catch (_) {}
      };

      const copyClipboardItem = async (item) => {
        try {
          await copyText(item.text, `clip-${item.id}`);
          setClipboardCopiedId(item.id);
          setTimeout(() => setClipboardCopiedId(''), 1800);
        } catch (_) {}
      };

      const runDiagnostics = async () => {
        setDiagOpen(true);
        setDiagLoading(true);
        try {
          const res = await fetch('/api/diagnose');
          const data = await res.json();
          if (res.ok) {
            setDiagReport(data);
          } else {
            showToast(data.error || 'Diagnostic failed', 'error');
          }
        } catch (err) {
          showToast(err.message || 'Diagnostic failed', 'error');
        } finally {
          setDiagLoading(false);
        }
      };

      const downloadSelectedFiles = () => {
        if (selectedFiles.length === 0) return;
        const selectedEntries = selectedFiles
          .map(p => files.find(f => f.path === p))
          .filter(Boolean);
        const hasFolder = selectedEntries.some(e => e.isDirectory);
        if (selectedFiles.length === 1 && !hasFolder) {
          showToast(`Downloading ${selectedEntries[0]?.name || 'file'}...`, 'success');
          triggerDownloadUrl(selectedFiles[0]);
          return;
        }
        showToast(`Preparing ZIP archive for ${selectedFiles.length} item${selectedFiles.length > 1 ? 's' : ''}...`, 'success');
        const payload = JSON.stringify(selectedFiles);
        const encoded = encodeURIComponent(payload);
        if (encoded.length <= 1600) {
          const a = document.createElement('a');
          a.href = `/api/download-zip?paths=${encoded}`;
          a.download = 'MatrixWifi-Bundle.zip';
          a.style.display = 'none';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        } else {
          const form = document.createElement('form');
          form.method = 'POST';
          form.action = '/api/download-zip';
          form.style.display = 'none';
          const input = document.createElement('input');
          input.type = 'hidden';
          input.name = 'payload';
          input.value = payload;
          form.appendChild(input);
          document.body.appendChild(form);
          form.submit();
          document.body.removeChild(form);
        }
      };

      const deleteSelectedFiles = async () => {
        if (selectedFiles.length === 0) return;
        if (!confirm(`Delete ${selectedFiles.length} selected item(s)?`)) return;
        let removed = 0;
        try {
          const res = await fetch('/api/delete-batch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ paths: selectedFiles })
          });
          if (res.ok) {
            const data = await res.json();
            removed = data.count ?? selectedFiles.length;
          } else if (res.status === 404) {
            for (const filePath of selectedFiles) {
              try {
                const r = await fetch(`/api/delete?file=${encodeURIComponent(filePath)}`, { method: 'DELETE' });
                if (r.ok) removed++;
              } catch (_) {}
            }
          }
        } catch (_) {}
        setSelectedFiles([]);
        fetchFiles(currentPath);
        showToast(`Deleted ${removed} item${removed === 1 ? '' : 's'}`, removed > 0 ? 'success' : 'error');
      };

      const getMediaKind = (name) => {
        const ext = (name || '').split('.').pop().toLowerCase();
        if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg'].includes(ext)) return 'image';
        if (['mp4', 'm4v', 'mkv', 'mov', 'webm', '3gp'].includes(ext)) return 'video';
        if (['mp3', 'wav', 'm4a', 'ogg'].includes(ext)) return 'audio';
        return 'other';
      };

      const previewableFiles = files.filter(f => !f.isDirectory && !f.isDrive && ['image', 'video', 'audio'].includes(getMediaKind(f.name)));

      const openPreview = (file) => {
        const kind = getMediaKind(file.name);
        if (kind === 'other') return;
        setPreviewFile({ ...file, kind });
      };

      const stepPreview = (delta) => {
        if (!previewFile || previewableFiles.length === 0) return;
        const idx = previewableFiles.findIndex(f => f.path === previewFile.path);
        const nextIdx = (idx + delta + previewableFiles.length) % previewableFiles.length;
        const next = previewableFiles[nextIdx];
        if (next) setPreviewFile({ ...next, kind: getMediaKind(next.name) });
      };

      const deleteFile = async (filePath, fileName) => {
        if (!confirm(`Delete "${fileName || filePath}"?`)) return;
        try {
          const res = await fetch(`/api/delete?file=${encodeURIComponent(filePath)}`, { method: 'DELETE' });
          if (res.ok) {
            fetchFiles(currentPath);
            showToast(`Removed ${fileName || 'item'}`, 'success');
          } else {
            showToast('Could not remove item', 'error');
          }
        } catch (err) {
          showToast('Delete failed: ' + err.message, 'error');
        }
      };

      const formatBytes = (bytes) => {
        if (!bytes || bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
      };

      const primaryUrl = `ftp://${selectedIp || '127.0.0.1'}:${status?.port || 2121}`;
      const webUrl = `http://${selectedIp || '127.0.0.1'}:${status?.webPort || 8080}`;
      const qrTargetUrl = qrType === 'web' ? webUrl : primaryUrl;

      const navItems = [
        { id: 'hub', label: 'Server Hub', icon: Icons.Transceiver },
        { id: 'client', label: 'FTP Client', icon: Icons.Swap },
        { id: 'files', label: 'Files & Drives', icon: Icons.Folder },
        { id: 'settings', label: 'Configuration', icon: Icons.Settings },
        { id: 'logs', label: 'Activity Logs', icon: Icons.Terminal },
      ];

      return (
        <div className="min-h-screen flex flex-col bg-[#090A0D] text-[#F4F5F7]">
          {/* Precision Top Instrument Bar */}
          <header className="sticky top-0 z-40 border-b border-[#1E222D] bg-[#090A0D]/85 backdrop-blur-xl">
            <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
              <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bay-surface flex items-center justify-center text-[#4D8EFF] flex-shrink-0">
                  <Icons.Transceiver className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <h1 className="text-[13.5px] sm:text-base font-bold tracking-tight text-[#F4F5F7] whitespace-nowrap truncate">
                      MatrixWifi-Server&Client
                    </h1>
                    <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#171A22] text-[#9BA3B4] border border-[#262B38]">
                      v2.0
                    </span>
                  </div>
                  <p className="text-xs text-[#7F8799] hidden sm:block truncate">
                    Local wireless drive bridge and FTP console
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 flex-shrink-0">
                <div className="hidden md:flex items-center gap-2 recessed-well px-3 py-1.5 rounded-xl text-xs">
                  <span className="text-[#7F8799]">Network</span>
                  <select
                    value={selectedIp}
                    onChange={(e) => setSelectedIp(e.target.value)}
                    className="bg-transparent text-[#F4F5F7] font-mono text-xs focus:outline-none cursor-pointer"
                  >
                    {status?.ips?.map((ip, idx) => (
                      <option key={idx} value={ip.address} className="bg-[#12141A] text-[#F4F5F7]">
                        {ip.name}: {ip.address}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full bay-surface">
                  <span className={`w-2 h-2 rounded-full ${
                    status?.isRunning
                      ? 'bg-[#28D17C] shadow-[0_0_8px_rgba(40,209,124,0.8)]'
                      : 'bg-[#EF4444]'
                  }`} />
                  <span className="text-xs font-medium text-[#D1D6E0]">
                    {status?.isRunning ? 'Online' : 'Standby'}
                  </span>
                </div>
              </div>
            </div>

            {/* Segmented Tab Strip */}
            <div className="max-w-6xl mx-auto px-3 sm:px-6 pb-3 pt-1">
              <nav className="inline-flex max-w-full overflow-x-auto custom-scrollbar p-1 rounded-xl recessed-well gap-1">
                {navItems.map(tab => {
                  const TabIcon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`relative flex items-center gap-2 px-3.5 py-2 sm:py-1.5 rounded-lg text-sm sm:text-[13px] font-medium transition-colors whitespace-nowrap z-10 ${
                        active ? 'text-[#F4F5F7]' : 'text-[#7F8799] hover:text-[#CBD2DF]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="activeNavPill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-lg bay-surface -z-10"
                        />
                      )}
                      <TabIcon className={`w-4 h-4 sm:w-3.5 sm:h-3.5 ${active ? 'text-[#4D8EFF]' : ''}`} />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </header>

          {/* Main Content */}
          <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-8">
            {status?.authRequired ? (
              <div className="max-w-md mx-auto mt-8 p-6 sm:p-8 rounded-3xl panel-surface space-y-5">
                <div>
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md recessed-well text-sm sm:text-xs text-[#6DA2FF] mb-3">
                    <span>Protected server</span>
                  </div>
                  <h2 className="text-2xl sm:text-xl font-bold text-[#F4F5F7]">Sign in to MatrixWifi-Server&Client</h2>
                  <p className="text-[15px] sm:text-xs text-[#9BA3B4] sm:text-[#7F8799] mt-1.5 leading-relaxed">
                    Enter the username and password saved in Server configuration to browse or transfer files.
                  </p>
                </div>
                <form onSubmit={handleRemoteLogin} className="space-y-4">
                  <div>
                    <label className="block text-sm sm:text-xs font-medium text-[#9BA3B4] mb-1.5">Username</label>
                    <input
                      type="text"
                      value={loginForm.user}
                      onChange={(e) => setLoginForm({ ...loginForm, user: e.target.value })}
                      className="w-full recessed-well rounded-xl px-3.5 py-2.5 text-[15px] sm:text-sm text-[#F4F5F7] focus:outline-none focus:border-[#4D8EFF]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm sm:text-xs font-medium text-[#9BA3B4] mb-1.5">Password</label>
                    <input
                      type="password"
                      value={loginForm.password}
                      onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                      placeholder="Enter server password"
                      className="w-full recessed-well rounded-xl px-3.5 py-2.5 text-[15px] sm:text-sm text-[#F4F5F7] focus:outline-none focus:border-[#4D8EFF]"
                      required
                    />
                  </div>
                  {loginError && (
                    <div className="p-3 sm:p-2.5 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/30 text-sm sm:text-xs text-[#F87171]">
                      {loginError}
                    </div>
                  )}
                  <button
                    type="submit"
                    className="w-full py-3 bg-[#F4F5F7] hover:bg-white text-[#090A0D] text-[15px] sm:text-sm font-semibold rounded-xl transition-colors"
                  >
                    Sign in
                  </button>
                </form>
              </div>
            ) : (
            <>
            {/* TAB 1: SERVER HUB */}
            {activeTab === 'hub' && (
              <div className="space-y-6">
                {/* Signature Hero Transceiver Console */}
                <section className="relative overflow-hidden rounded-3xl panel-surface p-4 sm:p-9">
                  <div
                    className="pointer-events-none absolute -top-32 right-0 w-96 h-96 rounded-full opacity-20 blur-3xl"
                    style={{ background: status?.isRunning ? 'radial-gradient(circle, #4D8EFF 0%, transparent 70%)' : 'radial-gradient(circle, #3B4254 0%, transparent 70%)' }}
                  />

                  <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-9 items-center">
                    {/* Left: Endpoint Readout & Controls */}
                    <div className="lg:col-span-7 space-y-4 sm:space-y-5">
                      <div className="space-y-4 sm:space-y-3">
                        <div className="inline-flex items-center gap-2 px-2.5 py-1.5 sm:py-1 rounded-full recessed-well text-xs text-[#9BA3B4]">
                          <span className={`w-[7px] h-[7px] sm:w-1.5 sm:h-1.5 rounded-full ${status?.isRunning ? 'bg-[#28D17C]' : 'bg-[#6B7280]'}`} />
                          <span>RFC 959 passive engine · Multi-drive active</span>
                        </div>
                        <h2 className="text-[25px] sm:text-[32px] font-bold tracking-[-0.025em] text-[#F4F5F7] leading-tight">
                          {status?.isRunning ? 'Ready for wireless file transfer' : 'Transceiver is in standby'}
                        </h2>
                        <p className="text-sm text-[#9BA3B4] max-w-xl leading-relaxed">
                          Transfer files wirelessly across phone to phone, phone to PC, PC to phone, and PC to PC via browser, FTP client, or File Explorer over local Wi-Fi.
                        </p>
                      </div>

                      {/* Two Tactile Endpoint Wells */}
                      <div className="space-y-4 sm:space-y-2.5">
                        {/* FTP Address */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 sm:p-2.5 sm:pl-4 rounded-2xl recessed-well">
                          <div className="flex items-center justify-between sm:justify-start gap-2 sm:gap-3 min-w-0 w-full sm:w-auto sm:flex-1">
                            <span className="text-[13px] sm:text-xs font-medium text-[#7F8799] sm:w-20 whitespace-nowrap flex-shrink-0">FTP host</span>
                            <span className="font-mono text-[13px] sm:text-sm tracking-[-0.02em] sm:tracking-normal text-[#F4F5F7] select-all whitespace-nowrap overflow-x-auto no-scrollbar text-right sm:text-left sm:truncate min-w-0 flex-1">
                              {primaryUrl}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 sm:gap-1.5 w-full sm:w-auto flex-shrink-0">
                            <button
                              onClick={() => copyText(primaryUrl, 'ftp')}
                              className="flex-1 sm:flex-none justify-center px-3 py-2.5 sm:py-1.5 rounded-xl bay-surface hover:border-[#3A4154] text-sm sm:text-xs font-medium text-[#E5E7EB] flex items-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              {copiedKey === 'ftp' ? <Icons.Check className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#28D17C]" /> : <Icons.Copy className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#8E95A5]" />}
                              <span>{copiedKey === 'ftp' ? 'Copied' : 'Copy'}</span>
                            </button>
                            <button
                              onClick={() => { setQrType('ftp'); setQrModalOpen(true); }}
                              className="flex-1 sm:flex-none justify-center px-3 py-2.5 sm:py-1.5 rounded-xl bay-surface hover:border-[#3A4154] text-sm sm:text-xs font-medium text-[#E5E7EB] flex items-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              <Icons.QrCode className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#4D8EFF]" />
                              <span>QR</span>
                            </button>
                          </div>
                        </div>

                        {/* Phone Browser Address */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 sm:p-2.5 sm:pl-4 rounded-2xl recessed-well">
                          <div className="flex items-center justify-between sm:justify-start gap-2 sm:gap-3 min-w-0 w-full sm:w-auto sm:flex-1">
                            <span className="text-[13px] sm:text-xs font-medium text-[#7F8799] sm:w-20 whitespace-nowrap flex-shrink-0">Phone web</span>
                            <a
                              href={webUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="font-mono text-[13px] sm:text-sm tracking-[-0.02em] sm:tracking-normal text-[#6DA2FF] hover:text-[#93BCFF] whitespace-nowrap overflow-x-auto no-scrollbar text-right sm:text-left sm:truncate min-w-0 flex-1 transition-colors"
                            >
                              {webUrl}
                            </a>
                          </div>
                          <div className="flex items-center gap-2 sm:gap-1.5 w-full sm:w-auto flex-shrink-0">
                            <button
                              onClick={() => copyText(webUrl, 'web')}
                              className="flex-1 sm:flex-none justify-center px-3 py-2.5 sm:py-1.5 rounded-xl bay-surface hover:border-[#3A4154] text-sm sm:text-xs font-medium text-[#E5E7EB] flex items-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              {copiedKey === 'web' ? <Icons.Check className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#28D17C]" /> : <Icons.Copy className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#8E95A5]" />}
                              <span>{copiedKey === 'web' ? 'Copied' : 'Copy'}</span>
                            </button>
                            <button
                              onClick={() => { setQrType('web'); setQrModalOpen(true); }}
                              className="flex-1 sm:flex-none justify-center px-3 py-2.5 sm:py-1.5 rounded-xl bg-[#F4F5F7] hover:bg-white text-sm sm:text-xs font-semibold text-[#090A0D] flex items-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              <Icons.QrCode className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#4D8EFF] sm:text-[#090A0D]" />
                              <span>Scan Phone</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Spec Strip */}
                      <div className="flex flex-wrap items-center gap-x-4 sm:gap-x-6 gap-y-2 text-[13px] sm:text-xs text-[#7F8799]">
                        <div className="flex items-center gap-1.5 sm:gap-2">
                          <span>Port</span>
                          <span className="font-mono font-medium text-[#CBD2DF] tabular-nums">{status?.port || 2121}</span>
                        </div>
                        <div className="flex items-center gap-1.5 sm:gap-2">
                          <span>Access</span>
                          <span className="font-medium text-[#CBD2DF]">{status?.anonymous ? 'Anonymous open' : 'Password required'}</span>
                        </div>
                        <div className="flex items-center gap-1.5 sm:gap-2">
                          <span>Permissions</span>
                          <span className="font-medium text-[#CBD2DF]">{status?.readOnly ? 'Read only' : 'Read and write'}</span>
                        </div>
                        <div className="flex items-center gap-1.5 sm:gap-2">
                          <span>Drives</span>
                          <span className="font-mono font-medium text-[#CBD2DF]">{status?.drives?.join(', ') || 'C'}</span>
                        </div>
                      </div>
                    </div>

                    {/* Right: Hardware Transceiver Power Core */}
                    <div className="lg:col-span-5 flex flex-col items-center justify-center pt-2.5 pb-1 sm:py-2">
                      <div className="relative w-44 h-44 sm:w-[200px] sm:h-[200px] flex items-center justify-center">
                        {/* Outer calibrated bezel */}
                        <div className="absolute inset-0 rounded-full border border-[#222632] bg-[#0D0E13]/80" />
                        <div className="absolute inset-4 sm:inset-5 rounded-full border border-dashed border-[#272C3A]" />

                        {status?.isRunning && (
                          <>
                            <div className="absolute inset-3 sm:inset-4 rounded-full border border-[#4D8EFF]/35 rf-pulse-ring" />
                            <div className="absolute inset-3 sm:inset-4 rounded-full border border-[#4D8EFF]/20 rf-pulse-ring" style={{ animationDelay: '1.6s' }} />
                          </>
                        )}

                        <motion.button
                          whileTap={{ scale: 0.94 }}
                          transition={{ type: 'spring', stiffness: 380, damping: 24 }}
                          onClick={toggleServer}
                          className={`relative z-10 w-[124px] h-[124px] sm:w-32 sm:h-32 rounded-full flex flex-col items-center justify-center gap-1.5 border transition-all cursor-pointer ${
                            status?.isRunning
                              ? 'bg-[#171A22] border-[#4D8EFF]/50 text-[#F4F5F7] shadow-[0_0_40px_-8px_rgba(77,142,255,0.45),inset_0_1px_1px_rgba(255,255,255,0.08)] hover:border-[#4D8EFF]'
                              : 'bg-[#13151B] border-[#2A2F3D] text-[#9BA3B4] shadow-[inset_0_1px_1px_rgba(255,255,255,0.04)] hover:text-[#F4F5F7] hover:border-[#3C4356]'
                          }`}
                        >
                          <Icons.Power className={`w-7 h-7 ${status?.isRunning ? 'text-[#4D8EFF]' : 'text-[#8E95A5]'}`} />
                          <span className="text-sm sm:text-xs font-semibold tracking-wide">
                            {status?.isRunning ? 'Stop server' : 'Start server'}
                          </span>
                        </motion.button>
                      </div>
                      <button
                        onClick={() => setActiveTab('files')}
                        className="mt-3.5 text-sm sm:text-xs font-medium text-[#6DA2FF] hover:text-[#93BCFF] transition-colors"
                      >
                        Open local file browser
                      </button>
                      <button
                        onClick={runDiagnostics}
                        className="mt-2 px-3 py-1.5 rounded-lg bay-surface hover:border-[#3A4154] text-xs font-medium text-[#CBD2DF] hover:text-white flex items-center gap-1.5 transition-colors"
                      >
                        <Icons.Pulse className="w-3.5 h-3.5 text-[#4D8EFF]" />
                        <span>{diagLoading ? 'Diagnosing...' : 'Test Connection & Firewall'}</span>
                      </button>
                    </div>
                  </div>
                </section>

                {/* Connection & Firewall Troubleshooter Panel */}
                {diagOpen && (
                  <section className="p-5 sm:p-6 rounded-2xl panel-surface space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bay-surface flex items-center justify-center text-[#4D8EFF]">
                          <Icons.Pulse className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="text-base sm:text-sm font-semibold text-[#F4F5F7]">Connection & Firewall Troubleshooter</h3>
                          <p className="text-xs text-[#7F8799]">Live Wi-Fi adapter, HTTP port & FTP transceiver checks</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={runDiagnostics}
                          disabled={diagLoading}
                          className="px-3 py-1.5 rounded-lg bay-surface hover:border-[#3A4154] text-xs font-medium text-[#E5E7EB] flex items-center gap-1.5 transition-colors"
                        >
                          <Icons.Refresh className={`w-3.5 h-3.5 ${diagLoading ? 'animate-spin text-[#4D8EFF]' : ''}`} />
                          <span>Re-run</span>
                        </button>
                        <button
                          onClick={() => setDiagOpen(false)}
                          className="p-1.5 rounded-lg bay-surface text-[#8E95A5] hover:text-white transition-colors"
                          title="Close troubleshooter"
                        >
                          <Icons.Close className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {diagLoading ? (
                      <div className="py-6 text-center text-xs text-[#7F8799]">Testing local network interfaces and ports...</div>
                    ) : diagReport?.checks ? (
                      <div className="space-y-2.5">
                        {diagReport.checks.map((chk) => {
                          const badgeCls = chk.status === 'pass'
                            ? 'bg-[#28D17C]/15 text-[#28D17C] border-[#28D17C]/30'
                            : chk.status === 'warn'
                              ? 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/30'
                              : 'bg-[#EF4444]/15 text-[#F87171] border-[#EF4444]/30';
                          const label = chk.status === 'pass' ? 'OK' : (chk.status === 'warn' ? 'STANDBY / CHECK' : 'ISSUE');
                          return (
                            <div key={chk.id} className="p-3.5 rounded-xl bay-surface space-y-1.5">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="text-sm font-semibold text-[#F4F5F7]">{chk.title}</span>
                                <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${badgeCls}`}>{label}</span>
                              </div>
                              <p className="text-xs text-[#CBD2DF]">{chk.detail}</p>
                              <p className="text-xs text-[#7F8799]">Tip: {chk.tip}</p>
                            </div>
                          );
                        })}
                      </div>
                    ) : null}
                  </section>
                )}

                {/* Live Telemetry Strip (Asymmetric clean metrics) */}
                <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-5 rounded-2xl panel-surface flex items-start justify-between">
                    <div>
                      <p className="text-sm sm:text-xs font-medium text-[#8E95A5] sm:text-[#7F8799]">Connected clients</p>
                      <p className="text-3xl font-bold tracking-tight text-[#F4F5F7] mt-1.5 tabular-nums">
                        {status?.activeClients?.length || 0}
                      </p>
                      <p className="text-sm sm:text-xs text-[#7F8799] sm:text-[#6B7280] mt-1">
                        {status?.activeClients?.length ? 'Active FTP sessions' : 'Waiting for connection'}
                      </p>
                    </div>
                    <span className={`w-2.5 h-2.5 sm:w-2 sm:h-2 rounded-full mt-1 ${status?.activeClients?.length ? 'bg-[#28D17C]' : 'bg-[#2E3444]'}`} />
                  </div>

                  <div className="p-5 rounded-2xl panel-surface flex items-start justify-between">
                    <div>
                      <p className="text-sm sm:text-xs font-medium text-[#8E95A5] sm:text-[#7F8799]">Received by server</p>
                      <p className="text-3xl font-bold tracking-tight text-[#F4F5F7] mt-1.5 tabular-nums">
                        {formatBytes(status?.bytesUploaded || 0)}
                      </p>
                      <p className="text-sm sm:text-xs text-[#7F8799] sm:text-[#6B7280] mt-1">Incoming uploads</p>
                    </div>
                    <div className="p-2.5 sm:p-2 rounded-xl recessed-well text-[#4D8EFF]">
                      <Icons.Upload className="w-5 h-5 sm:w-4 sm:h-4" />
                    </div>
                  </div>

                  <div className="p-5 rounded-2xl panel-surface flex items-start justify-between">
                    <div>
                      <p className="text-sm sm:text-xs font-medium text-[#8E95A5] sm:text-[#7F8799]">Sent from server</p>
                      <p className="text-3xl font-bold tracking-tight text-[#F4F5F7] mt-1.5 tabular-nums">
                        {formatBytes(status?.bytesDownloaded || 0)}
                      </p>
                      <p className="text-sm sm:text-xs text-[#7F8799] sm:text-[#6B7280] mt-1">Outgoing downloads</p>
                    </div>
                    <div className="p-2.5 sm:p-2 rounded-xl recessed-well text-[#28D17C]">
                      <Icons.Download className="w-5 h-5 sm:w-4 sm:h-4" />
                    </div>
                  </div>
                </section>

                {/* Wi-Fi Clipboard & Quick Note Sync */}
                <section className="p-5 sm:p-6 rounded-2xl panel-surface space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 sm:w-9 sm:h-9 rounded-xl bay-surface flex items-center justify-center text-[#4D8EFF]">
                        <Icons.Clipboard className="w-5 h-5 sm:w-4 sm:h-4" />
                      </div>
                      <div>
                        <h3 className="text-base sm:text-sm font-semibold text-[#F4F5F7]">Wi-Fi Clipboard & Quick Link Share</h3>
                        <p className="text-sm sm:text-xs text-[#7F8799]">Instantly beam URLs, OTPs, or notes between connected devices</p>
                      </div>
                    </div>
                    {clipboardItems.length > 0 && (
                      <button
                        onClick={clearClipboard}
                        className="px-3 py-1.5 rounded-lg bay-surface hover:border-[#3A4154] text-xs font-medium text-[#9BA3B4] hover:text-[#F87171] transition-colors"
                      >
                        Clear history
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      value={clipboardInput}
                      onChange={(e) => setClipboardInput(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !clipboardSending) sendClipboardText(); }}
                      placeholder="Type or paste a URL, note, or code to share over Wi-Fi..."
                      className="flex-1 px-3.5 py-2.5 rounded-xl recessed-well text-sm text-[#F4F5F7] placeholder-[#6B7280] focus:outline-none focus:border-[#4D8EFF]"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        onClick={pasteAndSendClipboard}
                        disabled={clipboardSending}
                        className="px-3.5 py-2.5 rounded-xl bay-surface hover:border-[#3A4154] text-xs font-medium text-[#E5E7EB] whitespace-nowrap transition-colors"
                      >
                        Paste & Send
                      </button>
                      <button
                        onClick={() => sendClipboardText()}
                        disabled={clipboardSending || !clipboardInput.trim()}
                        className="px-4 py-2.5 rounded-xl bg-[#4D8EFF] hover:bg-[#629BFF] disabled:opacity-45 text-xs font-semibold text-white whitespace-nowrap transition-colors"
                      >
                        {clipboardSending ? 'Sending...' : 'Send to Wi-Fi'}
                      </button>
                    </div>
                  </div>

                  {clipboardItems.length > 0 && (
                    <div className="space-y-2 max-h-56 overflow-y-auto custom-scrollbar pr-1">
                      {clipboardItems.map((item) => {
                        const isLink = /^https?:\/\/\S+$/i.test((item.text || '').trim());
                        return (
                          <div key={item.id} className="p-3 rounded-xl bay-surface flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              {isLink ? (
                                <a
                                  href={item.text.trim()}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-sm font-mono text-[#6DA2FF] hover:underline break-all"
                                >
                                  {item.text}
                                </a>
                              ) : (
                                <p className="text-sm text-[#F4F5F7] break-words whitespace-pre-wrap">{item.text}</p>
                              )}
                              <div className="text-[11px] text-[#7F8799] mt-1 flex items-center gap-2">
                                <span>{item.sender || 'Device'}</span>
                                <span>•</span>
                                <span>{item.timestamp}</span>
                              </div>
                            </div>
                            <button
                              onClick={() => copyClipboardItem(item)}
                              className="px-2.5 py-1.5 rounded-lg recessed-well hover:border-[#3A4154] text-xs font-medium text-[#CBD2DF] flex items-center gap-1.5 flex-shrink-0 transition-colors"
                            >
                              {clipboardCopiedId === item.id
                                ? <Icons.Check className="w-3.5 h-3.5 text-[#28D17C]" />
                                : <Icons.Copy className="w-3.5 h-3.5 text-[#8E95A5]" />}
                              <span>{clipboardCopiedId === item.id ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Connection Instructions */}
                <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-5 sm:p-6 rounded-2xl panel-surface space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 sm:w-9 sm:h-9 rounded-xl bay-surface flex items-center justify-center text-[#9BA3B4]">
                        <Icons.Laptop className="w-5 h-5 sm:w-4 sm:h-4" />
                      </div>
                      <div>
                        <h3 className="text-base sm:text-sm font-semibold text-[#F4F5F7]">Connect from another computer</h3>
                        <p className="text-sm sm:text-xs text-[#7F8799]">Mount in Windows File Explorer or Finder</p>
                      </div>
                    </div>
                    <ol className="space-y-3 sm:space-y-2.5 text-[15px] sm:text-xs text-[#9BA3B4] leading-relaxed">
                      <li className="flex gap-2.5">
                        <span className="font-mono text-[#6B7280]">1.</span>
                        <span>Open Windows File Explorer with <kbd className="px-1.5 py-0.5 rounded bg-[#181B23] border border-[#272C3A] text-[#E5E7EB] font-mono">Win + E</kbd>.</span>
                      </li>
                      <li className="flex gap-2.5">
                        <span className="font-mono text-[#6B7280]">2.</span>
                        <span>Enter <code className="font-mono text-[#F4F5F7] bg-[#0B0C10] px-1.5 py-0.5 rounded border border-[#1E222D]">{primaryUrl}</code> in the address bar.</span>
                      </li>
                      <li className="flex gap-2.5">
                        <span className="font-mono text-[#6B7280]">3.</span>
                        <span>Drives <span className="font-mono text-[#D1D6E0]">{status?.drives?.join(', ') || 'C'}</span> appear as folders for drag-and-drop transfer.</span>
                      </li>
                    </ol>
                    {isDesktopLocalHost && (
                      <div className="pt-1">
                        <button
                          onClick={() => openInNativeExplorer('self')}
                          className="w-full sm:w-auto px-4 py-2 rounded-xl bay-surface hover:border-[#4D8EFF]/60 text-xs font-semibold text-[#F4F5F7] flex items-center justify-center gap-2 transition-colors"
                        >
                          <Icons.Folder className="w-4 h-4 text-[#4D8EFF]" />
                          <span>{nativeExplorerLabel}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="p-5 sm:p-6 rounded-2xl panel-surface space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 sm:w-9 sm:h-9 rounded-xl bay-surface flex items-center justify-center text-[#4D8EFF]">
                        <Icons.Phone className="w-5 h-5 sm:w-4 sm:h-4" />
                      </div>
                      <div>
                        <h3 className="text-base sm:text-sm font-semibold text-[#F4F5F7]">Connect from your phone</h3>
                        <p className="text-sm sm:text-xs text-[#7F8799]">Instant browser access or native FTP app</p>
                      </div>
                    </div>
                    <ol className="space-y-3 sm:space-y-2.5 text-[15px] sm:text-xs text-[#9BA3B4] leading-relaxed">
                      <li className="flex gap-2.5">
                        <span className="font-mono text-[#6B7280]">1.</span>
                        <span>Join the same Wi-Fi network and <button onClick={() => { setQrType('web'); setQrModalOpen(true); }} className="text-[#6DA2FF] hover:underline font-medium">scan the QR code</button> to open the web drive explorer.</span>
                      </li>
                      <li className="flex gap-2.5">
                        <span className="font-mono text-[#6B7280]">2.</span>
                        <span>Tap any drive or shortcut such as Downloads, then choose Upload here.</span>
                      </li>
                      <li className="flex gap-2.5">
                        <span className="font-mono text-[#6B7280]">3.</span>
                        <span>In Solid Explorer or Cx File Explorer, add host <span className="font-mono text-[#F4F5F7]">{selectedIp}</span> on port <span className="font-mono text-[#F4F5F7]">{status?.port}</span>.</span>
                      </li>
                    </ol>
                  </div>
                </section>

                {/* Active Connected Sessions */}
                {status?.activeClients && status.activeClients.length > 0 && (
                  <section className="p-5 sm:p-6 rounded-2xl panel-surface">
                    <h3 className="text-base sm:text-sm font-semibold text-[#F4F5F7] mb-4">Active FTP sessions</h3>
                    <div className="divide-y divide-[#1E222D]">
                      {status.activeClients.map((client, idx) => (
                        <div key={idx} className="py-3 flex items-center justify-between gap-4">
                          <div className="flex items-center gap-3">
                            <span className="w-8 h-8 sm:w-7 sm:h-7 rounded-lg recessed-well flex items-center justify-center font-mono text-sm sm:text-xs text-[#9BA3B4]">
                              {idx + 1}
                            </span>
                            <div>
                              <div className="font-mono text-sm text-[#F4F5F7]">{client.remoteAddress}</div>
                              <div className="text-[13px] sm:text-xs text-[#7F8799]">
                                User {client.user} · Path {client.currentDir || '/'}
                              </div>
                            </div>
                          </div>
                          <span className="text-[13px] sm:text-xs px-3 py-1 rounded-full bay-surface text-[#28D17C] font-medium">
                            Connected
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Nearby MatrixWifi Devices (Desktop mDNS + Mobile NSD/Bonjour Radar) */}
                <section className="p-5 sm:p-6 rounded-2xl panel-surface">
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <div>
                      <h3 className="text-base sm:text-sm font-semibold text-[#F4F5F7]">Nearby MatrixWifi device radar</h3>
                      <p className="text-sm sm:text-xs text-[#7F8799]">Auto-discovers phones &amp; computers on your Wi-Fi or hotspot</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-sm sm:text-xs font-mono px-2.5 py-1 rounded-lg recessed-well ${peers?.length ? 'text-[#28D17C]' : 'text-[#8E95A5]'}`}>
                        {peers?.length || 0} found
                      </span>
                      <button
                        onClick={() => refreshPeers(true)}
                        className="px-3 py-1.5 rounded-lg bay-surface hover:border-[#3A4154] text-xs font-medium text-[#E5E7EB] flex items-center gap-1.5 transition-colors"
                      >
                        <Icons.Refresh className="w-3.5 h-3.5 text-[#4D8EFF]" />
                        <span>Scan</span>
                      </button>
                    </div>
                  </div>
                  {peers && peers.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {peers.map((peer, idx) => (
                        <div key={idx} className="p-4 rounded-xl bay-surface flex items-center justify-between gap-3 flex-wrap">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 sm:w-9 sm:h-9 rounded-lg recessed-well flex items-center justify-center text-[#4D8EFF] flex-shrink-0">
                              {renderDeviceIcon(peer.platform, peer.name, 'w-5 h-5 sm:w-4 sm:h-4')}
                            </div>
                            <div className="min-w-0">
                              <div className="text-[15px] sm:text-sm font-semibold text-[#F4F5F7] truncate">{peer.name}</div>
                              <div className="text-[13px] sm:text-xs font-mono text-[#7F8799] truncate">{peer.host}:{peer.port}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => {
                                const cfg = {
                                  name: peer.name,
                                  protocol: 'ftp',
                                  host: peer.host,
                                  port: peer.port || 2121,
                                  user: 'anonymous',
                                  password: '',
                                  icon: peer.platform === 'ios' || peer.platform === 'android' ? 'phone' : 'laptop'
                                };
                                setClientForm(cfg);
                                setActiveTab('client');
                                connectFtpClient(cfg);
                              }}
                              className="px-3 py-1.5 rounded-lg bay-surface hover:border-[#4D8EFF] text-xs font-semibold text-[#6DA2FF] hover:text-white whitespace-nowrap transition-colors"
                            >
                              Connect FTP
                            </button>
                            <a
                              href={peer.webUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="px-3 py-1.5 rounded-lg bg-[#4D8EFF] hover:bg-[#629BFF] text-xs font-semibold text-white whitespace-nowrap transition-colors"
                            >
                              Open Web
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-xl recessed-well text-xs text-[#7F8799] flex flex-wrap items-center justify-between gap-2">
                      <span>No other MatrixWifi instances detected yet. Start the server on another phone or computer on this Wi-Fi and click Scan.</span>
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* TAB 2: FILES & DRIVES */}
            {activeTab === 'files' && (
              <div
                className="space-y-4 relative"
                onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
              >
                {/* Drop overlay */}
                {isDragging && (
                  <div className="fixed inset-4 z-50 rounded-3xl border-2 border-dashed border-[#4D8EFF] bg-[#090A0D]/85 backdrop-blur-sm flex flex-col items-center justify-center gap-2 pointer-events-none">
                    <div className="w-12 h-12 rounded-2xl bay-surface flex items-center justify-center text-[#4D8EFF]">
                      <Icons.Upload className="w-6 h-6" />
                    </div>
                    <p className="text-sm font-semibold text-[#F4F5F7]">
                      Drop file(s) to upload into {currentPath === 'DRIVES' ? 'Downloads' : currentPath}
                    </p>
                  </div>
                )}

                {/* Quick Drives & Folder Shortcuts */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => fetchFiles('DRIVES')}
                    className={`px-3.5 py-2 sm:px-3 sm:py-1.5 rounded-xl text-sm sm:text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap ${
                      currentPath === 'DRIVES'
                        ? 'bg-[#F4F5F7] text-[#090A0D] font-semibold'
                        : 'bay-surface text-[#9BA3B4] hover:text-[#F4F5F7]'
                    }`}
                  >
                    <Icons.Drive className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    <span>All drives</span>
                  </button>

                  {drivesList.map((d, i) => (
                    <button
                      key={i}
                      onClick={() => fetchFiles(d.path)}
                      className={`px-3.5 py-2 sm:px-3 sm:py-1.5 rounded-xl text-sm sm:text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        (currentPath.startsWith(d.path) || currentPath.startsWith(d.name))
                          ? 'bg-[#4D8EFF]/15 text-[#6DA2FF] border border-[#4D8EFF]/40'
                          : 'bay-surface text-[#9BA3B4] hover:text-[#F4F5F7]'
                      }`}
                    >
                      <span className="font-mono font-semibold">{d.name}</span>
                      <span>{d.name.endsWith(':') ? 'Drive' : 'Storage'}</span>
                    </button>
                  ))}

                  <div className="h-4 w-px bg-[#232733] mx-1 flex-shrink-0" />

                  {shortcutsList.map((s, i) => (
                    <button
                      key={i}
                      onClick={() => fetchFiles(s.path)}
                      className={`px-3.5 py-2 sm:px-3 sm:py-1.5 rounded-xl text-sm sm:text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        currentPath === s.path
                          ? 'bg-[#4D8EFF]/15 text-[#6DA2FF] border border-[#4D8EFF]/40'
                          : 'bay-surface text-[#8E95A5] hover:text-[#F4F5F7]'
                      }`}
                    >
                      <ShortcutIcon type={s.icon} />
                      <span>{s.name}</span>
                    </button>
                  ))}
                </div>

                {/* Location Breadcrumb & Action Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl panel-surface">
                  <div className="flex items-center gap-1 text-sm sm:text-xs overflow-x-auto custom-scrollbar py-0.5 min-w-0">
                    <span className="text-[#6B7280] font-medium mr-1.5 flex-shrink-0">Location</span>
                    <button
                      onClick={() => fetchFiles('DRIVES')}
                      className={`px-2.5 py-1 rounded-lg font-medium transition-colors whitespace-nowrap ${
                        currentPath === 'DRIVES'
                          ? 'bg-[#1D2230] text-[#F4F5F7] border border-[#2E3548]'
                          : 'text-[#8E95A5] hover:text-[#F4F5F7] hover:bg-[#171A22]'
                      }`}
                    >
                      Drives
                    </button>

                    {currentPath && currentPath !== 'DRIVES' && currentPath.split(/[\/\\]/).filter(Boolean).map((part, idx, arr) => {
                      const slicePath = arr[0].endsWith(':')
                        ? (idx === 0 ? arr[0] + '\\' : arr.slice(0, idx + 1).join('\\'))
                        : '/' + arr.slice(0, idx + 1).join('/');
                      const isLast = idx === arr.length - 1;

                      return (
                        <React.Fragment key={idx}>
                          <span className="text-[#454B5C] select-none">/</span>
                          <button
                            onClick={() => !isLast && fetchFiles(slicePath)}
                            className={`px-2 py-1 rounded-lg font-mono transition-colors whitespace-nowrap ${
                              isLast
                                ? 'bg-[#1D2230] text-[#6DA2FF] font-semibold border border-[#2D364D]'
                                : 'text-[#9BA3B4] hover:text-[#F4F5F7] hover:bg-[#171A22]'
                            }`}
                          >
                            {part}
                          </button>
                        </React.Fragment>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                    {currentPath && currentPath !== 'DRIVES' && (
                      <button
                        onClick={() => setAsFtpRoot(currentPath)}
                        className={`px-3.5 py-2 sm:px-3 sm:py-1.5 text-sm sm:text-xs font-medium rounded-xl flex items-center gap-1.5 transition-colors ${
                          activeFtpRoot === currentPath
                            ? 'bg-[#28D17C]/15 text-[#34DF8A] border border-[#28D17C]/40'
                            : 'bay-surface text-[#CBD2DF] hover:border-[#3A4154]'
                        }`}
                        title="Pin this folder as default FTP startup root"
                      >
                        <Icons.Pin className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        <span className="hidden sm:inline">{activeFtpRoot === currentPath ? 'Pinned root' : 'Pin folder'}</span>
                      </button>
                    )}

                    {currentPath && currentPath !== 'DRIVES' && (
                      <div className="flex recessed-well p-0.5 rounded-xl">
                        <button
                          onClick={() => setViewMode('list')}
                          className={`px-3 py-1.5 text-sm sm:text-xs sm:px-2.5 rounded-lg font-medium flex items-center gap-1.5 transition-colors ${
                            viewMode === 'list' ? 'bay-surface text-[#F4F5F7]' : 'text-[#7F8799] hover:text-[#CBD2DF]'
                          }`}
                          title="List view"
                        >
                          <Icons.List className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          <span className="hidden md:inline">List</span>
                        </button>
                        <button
                          onClick={() => setViewMode('gallery')}
                          className={`px-3 py-1.5 text-sm sm:text-xs sm:px-2.5 rounded-lg font-medium flex items-center gap-1.5 transition-colors ${
                            viewMode === 'gallery' ? 'bay-surface text-[#F4F5F7]' : 'text-[#7F8799] hover:text-[#CBD2DF]'
                          }`}
                          title="Gallery thumbnail view"
                        >
                          <Icons.Grid className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          <span className="hidden md:inline">Gallery</span>
                        </button>
                      </div>
                    )}

                    <button
                      onClick={() => fetchFiles(currentPath)}
                      className="p-2.5 sm:p-2 rounded-xl bay-surface hover:border-[#3A4154] text-[#9BA3B4] hover:text-[#F4F5F7] transition-colors"
                      title="Refresh directory"
                    >
                      <Icons.Refresh className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    </button>

                    {currentPath && currentPath !== 'DRIVES' ? (
                      <label className={`px-4 py-2 sm:px-3.5 sm:py-1.5 bg-[#F4F5F7] hover:bg-white text-sm sm:text-xs font-semibold rounded-xl text-[#090A0D] flex items-center gap-1.5 cursor-pointer transition-colors ${uploadState?.status === 'uploading' ? 'opacity-50 pointer-events-none' : ''}`}>
                        <Icons.Upload className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        <span>Upload files</span>
                        <input type="file" multiple onChange={handleFileUpload} className="hidden" />
                      </label>
                    ) : (
                      <button
                        onClick={() => {
                          const dl = shortcutsList.find(s => s.name === 'Downloads');
                          if (dl) fetchFiles(dl.path);
                        }}
                        className="px-4 py-2 sm:px-3.5 sm:py-1.5 bg-[#4D8EFF] hover:bg-[#629BFF] text-sm sm:text-xs font-semibold rounded-xl text-white flex items-center gap-1.5 transition-colors"
                      >
                        <Icons.Download className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        <span>Open Downloads</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Horizontal Visual Upload Progress & Speed Bar */}
                <AnimatePresence>
                  {uploadState && (
                    <motion.div
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      className="p-4 sm:p-5 rounded-2xl panel-surface border-[#4D8EFF]/40 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-9 h-9 rounded-xl recessed-well flex items-center justify-center flex-shrink-0 ${
                            uploadState.status === 'completed' ? 'text-[#28D17C]' :
                            uploadState.status === 'error' ? 'text-[#EF4444]' : 'text-[#4D8EFF]'
                          }`}>
                            {uploadState.status === 'completed' ? <Icons.Check className="w-4 h-4" /> : <Icons.Upload className="w-4 h-4" />}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[#F4F5F7] truncate max-w-xs sm:max-w-md flex items-center gap-2">
                              <span className="truncate">{uploadState.fileName}</span>
                              {uploadState.batchTotal > 1 && (
                                <span className="text-[11px] px-2 py-0.5 rounded-md bay-surface text-[#CBD2DF] font-mono tabular-nums flex-shrink-0">
                                  {uploadState.batchIndex} / {uploadState.batchTotal}
                                </span>
                              )}
                              {uploadState.status === 'uploading' && (
                                <span className="text-[11px] px-2 py-0.5 rounded-md bg-[#4D8EFF]/15 text-[#6DA2FF] font-medium flex-shrink-0">
                                  Uploading
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[#8E95A5] font-mono tabular-nums mt-0.5 truncate">
                              {uploadState.batchTotal > 1 && uploadState.overallTotal > 0 ? (
                                <>
                                  {formatBytes(uploadState.overallLoaded)} / {formatBytes(uploadState.overallTotal)} ({Math.min(100, Math.round((uploadState.overallLoaded / uploadState.overallTotal) * 100))}%) · Remaining: {formatBytes(Math.max(0, uploadState.overallTotal - uploadState.overallLoaded))}
                                </>
                              ) : (
                                <>
                                  {formatBytes(uploadState.loaded)} / {formatBytes(uploadState.total)} · {uploadState.percent}% · Remaining: {formatBytes(Math.max(0, (uploadState.total || 0) - (uploadState.loaded || 0)))}
                                </>
                              )}
                              {' '}· Dest: <span className="text-[#D1D6E0]">{uploadState.destDir}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 self-end sm:self-auto flex-shrink-0">
                          {uploadState.status === 'uploading' && (
                            <>
                              <div className="px-3 py-1 rounded-lg recessed-well flex items-center gap-2">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#4D8EFF] animate-pulse" />
                                <span className="font-mono text-xs font-semibold text-[#6DA2FF] tabular-nums">
                                  {uploadState.speedStr}
                                </span>
                              </div>
                              <span className="text-xs font-mono text-[#9BA3B4] px-2.5 py-1 rounded-lg recessed-well tabular-nums">
                                {uploadState.etaStr}
                              </span>
                              <button
                                onClick={cancelUpload}
                                className="w-7 h-7 rounded-lg bay-surface hover:border-[#EF4444]/50 text-[#9BA3B4] hover:text-[#EF4444] flex items-center justify-center transition-colors"
                                title="Cancel upload"
                              >
                                <Icons.Close className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          {uploadState.status === 'completed' && (
                            <span className="px-3 py-1 rounded-lg bg-[#28D17C]/15 text-[#34DF8A] border border-[#28D17C]/30 text-xs font-medium flex items-center gap-1.5">
                              <Icons.Check className="w-3.5 h-3.5" />
                              <span>Transfer complete</span>
                            </span>
                          )}
                          {uploadState.status === 'error' && (
                            <span className="px-3 py-1 rounded-lg bg-[#EF4444]/15 text-[#F87171] border border-[#EF4444]/30 text-xs font-medium">
                              {uploadState.error || 'Transfer failed'}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="relative w-full h-2.5 recessed-well rounded-full overflow-hidden p-0.5">
                        <div
                          className={`h-full rounded-full relative overflow-hidden transition-all duration-150 ease-out ${
                            uploadState.status === 'completed'
                              ? 'bg-[#28D17C]'
                              : uploadState.status === 'error'
                                ? 'bg-[#EF4444]'
                                : 'bg-gradient-to-r from-[#3574E8] to-[#6DA2FF]'
                          }`}
                          style={{
                            width: `${Math.max(
                              2,
                              uploadState.batchTotal > 1 && uploadState.overallTotal > 0
                                ? Math.min(100, Math.round((uploadState.overallLoaded / uploadState.overallTotal) * 100))
                                : uploadState.percent
                            )}%`
                          }}
                        >
                          {uploadState.status === 'uploading' && (
                            <div className="absolute inset-0 bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.4),transparent)] shimmer-bar" />
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* File Explorer Container */}
                <div className="rounded-2xl panel-surface overflow-hidden">
                  {/* Drive Bay Grid when at Root */}
                  {isDrivesView && drivesList.length > 0 && (
                    <div className="p-4 sm:p-5">
                      <div className="flex items-center justify-between mb-4 gap-2">
                        <div>
                          <h3 className="text-base sm:text-sm font-semibold text-[#F4F5F7]">Mounted system drives</h3>
                          <p className="text-sm sm:text-xs text-[#7F8799]">Select any local volume to browse or upload files</p>
                        </div>
                        <span className="text-[13px] sm:text-xs font-mono text-[#7F8799] px-2.5 py-1 rounded-lg recessed-well flex-shrink-0">
                          {drivesList.length} available
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                        {drivesList.map((d, i) => (
                          <motion.button
                            key={i}
                            whileTap={{ scale: 0.985 }}
                            onClick={() => fetchFiles(d.path)}
                            className="p-4 rounded-xl bay-surface hover:border-[#4D8EFF]/60 text-left transition-colors flex items-center justify-between group"
                          >
                            <div className="flex items-center gap-3.5">
                              <div className="w-11 h-11 sm:w-10 sm:h-10 rounded-xl recessed-well flex items-center justify-center text-[#4D8EFF] group-hover:text-[#6DA2FF] transition-colors">
                                <Icons.Drive className="w-5 h-5" />
                              </div>
                              <div>
                                <div className="text-base sm:text-sm font-semibold text-[#F4F5F7] flex items-center gap-2">
                                  <span className="font-mono">{d.name}</span>
                                  <span className="text-xs sm:text-[11px] font-normal px-2 py-0.5 rounded bg-[#12141A] text-[#8E95A5] border border-[#232733]">
                                    {d.name.startsWith('C') ? 'System' : 'Volume'}
                                  </span>
                                </div>
                                <div className="text-sm sm:text-xs text-[#7F8799] mt-0.5">Open directory</div>
                              </div>
                            </div>
                            <Icons.ChevronRight className="w-5 h-5 sm:w-4 sm:h-4 text-[#6B7280] group-hover:text-[#F4F5F7] group-hover:translate-x-0.5 transition-all" />
                          </motion.button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Parent Row */}
                  {parentPath && (
                    <button
                      onClick={() => fetchFiles(parentPath)}
                      className="w-full p-3.5 px-4 sm:px-5 flex items-center gap-3 bg-[#101218] hover:bg-[#171A22] text-[#6DA2FF] text-[15px] sm:text-xs font-medium border-b border-[#1E222D] transition-colors text-left"
                    >
                      <Icons.ArrowUp className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                      <span className="font-mono">.. Parent folder</span>
                    </button>
                  )}

                  {/* Batch Multi-Select Bar */}
                  {!isDrivesView && !filesLoading && selectableFiles.length > 0 && (
                    <div className="px-4 sm:px-5 py-3 sm:py-2.5 flex flex-wrap items-center justify-between gap-3 bg-[#0E1016] border-b border-[#1E222D]">
                      <button
                        onClick={toggleSelectAll}
                        className="flex items-center gap-2.5 text-sm sm:text-xs font-medium text-[#CBD2DF] hover:text-white transition-colors"
                      >
                        <span className={`w-5 h-5 sm:w-4 sm:h-4 rounded border flex items-center justify-center transition-colors ${
                          selectedFiles.length === selectableFiles.length && selectableFiles.length > 0
                            ? 'bg-[#4D8EFF] border-[#4D8EFF] text-white'
                            : selectedFiles.length > 0
                              ? 'bg-[#4D8EFF]/30 border-[#4D8EFF] text-white'
                              : 'border-[#384052] bg-[#090A0D]'
                        }`}>
                          {selectedFiles.length > 0 && <Icons.Check className="w-3.5 h-3.5 sm:w-3 sm:h-3" />}
                        </span>
                        <span className="flex items-center gap-2 flex-wrap">
                          <span>
                            {selectedFiles.length > 0
                              ? `${selectedFiles.length} ${selectedFiles.length === 1 ? 'item' : 'items'} selected`
                              : `Select all (${selectableFiles.length})`}
                          </span>
                          {selectedFiles.length > 0 && selectedFilesBytes > 0 && (
                            <span className="font-mono text-[13px] sm:text-[11px] px-2 py-0.5 rounded-md recessed-well text-[#6DA2FF] tabular-nums">
                              {formatBytes(selectedFilesBytes)}
                            </span>
                          )}
                        </span>
                      </button>

                      {selectedFiles.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            onClick={downloadSelectedFiles}
                            className="px-3.5 py-2 sm:px-3 sm:py-1.5 rounded-lg bg-[#4D8EFF] hover:bg-[#629BFF] text-sm sm:text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap transition-colors"
                          >
                            <Icons.Download className="w-4 h-4 sm:w-3.5 sm:h-3.5 flex-shrink-0" />
                            <span>
                              {selectedFiles.length > 1 || selectedFiles.some(p => files.find(f => f.path === p)?.isDirectory)
                                ? `Download ZIP (${selectedFiles.length})`
                                : `Download (${selectedFiles.length})`}
                            </span>
                          </button>
                          <button
                            onClick={deleteSelectedFiles}
                            className="px-3.5 py-2 sm:px-3 sm:py-1.5 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/35 hover:bg-[#EF4444]/25 text-sm sm:text-xs font-semibold text-[#F87171] flex items-center gap-1.5 whitespace-nowrap transition-colors"
                          >
                            <Icons.Trash className="w-4 h-4 sm:w-3.5 sm:h-3.5 flex-shrink-0" />
                            <span>Delete ({selectedFiles.length})</span>
                          </button>
                          <button
                            onClick={() => setSelectedFiles([])}
                            className="px-2.5 py-2 sm:py-1.5 rounded-lg text-sm sm:text-xs text-[#8E95A5] hover:text-white whitespace-nowrap transition-colors"
                          >
                            Clear
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {filesLoading ? (
                    <div className="p-14 text-center text-[#7F8799] flex flex-col items-center gap-3">
                      <div className="w-6 h-6 sm:w-5 sm:h-5 border-2 border-[#4D8EFF] border-t-transparent rounded-full animate-spin" />
                      <span className="text-sm sm:text-xs">Reading directory...</span>
                    </div>
                  ) : isDrivesView ? null : files.length === 0 ? (
                    <div className="p-14 text-center text-[#7F8799] flex flex-col items-center gap-2">
                      <div className="w-11 h-11 sm:w-10 sm:h-10 rounded-xl bay-surface flex items-center justify-center text-[#6B7280] mb-1">
                        <Icons.Folder className="w-5 h-5" />
                      </div>
                      <p className="text-base sm:text-sm font-medium text-[#CBD2DF]">This folder is empty</p>
                      <p className="text-sm sm:text-xs">Drag a file anywhere here or use Upload files to add items.</p>
                    </div>
                  ) : viewMode === 'gallery' ? (
                    <div className="p-4 sm:p-5 space-y-5">
                      {/* Folders first as compact tiles */}
                      {files.some(f => f.isDirectory) && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                          {files.filter(f => f.isDirectory).map((folder, idx) => {
                            const folderSelected = selectedFiles.includes(folder.path);
                            return (
                              <div
                                key={idx}
                                onClick={() => fetchFiles(folder.path)}
                                className={`p-3 rounded-xl bay-surface flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                                  folderSelected ? 'ring-2 ring-[#4D8EFF] border-[#4D8EFF] bg-[#4D8EFF]/10' : 'hover:border-[#4D8EFF]/60'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-9 h-9 sm:w-8 sm:h-8 rounded-lg recessed-well flex items-center justify-center text-[#6DA2FF] flex-shrink-0">
                                    <Icons.Folder className="w-4 h-4" />
                                  </div>
                                  <span className="text-sm font-medium text-[#F4F5F7] truncate">{folder.name}</span>
                                </div>
                                {!folder.isDrive && (
                                  <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); toggleFileSelection(folder.path); }}
                                    className={`w-6 h-6 sm:w-5 sm:h-5 rounded border flex items-center justify-center flex-shrink-0 transition-colors ${
                                      folderSelected ? 'bg-[#4D8EFF] border-[#4D8EFF] text-white' : 'border-[#384052] bg-[#0B0C10]/80 hover:border-[#4D8EFF]'
                                    }`}
                                    title="Select folder"
                                  >
                                    {folderSelected && <Icons.Check className="w-3.5 h-3.5" />}
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Media & Files Thumbnail Grid */}
                      {files.some(f => !f.isDirectory) && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                          {files.filter(f => !f.isDirectory).map((file, idx) => {
                            const kind = getMediaKind(file.name);
                            const isSelected = selectedFiles.includes(file.path);
                            const isAndroid = status?.platform === 'android';
                            return (
                              <div
                                key={idx}
                                className={`group relative rounded-xl overflow-hidden bay-surface transition-all ${
                                  isSelected ? 'ring-2 ring-[#4D8EFF] border-[#4D8EFF]' : 'hover:border-[#3A4154]'
                                }`}
                              >
                                {/* Thumbnail area: Tap to preview photo/video */}
                                <div
                                  onClick={() => kind !== 'other' ? openPreview(file) : toggleFileSelection(file.path)}
                                  className="aspect-square bg-[#0B0C10] relative overflow-hidden cursor-pointer flex items-center justify-center"
                                >
                                  {kind === 'image' && (
                                    <img
                                      src={`/api/thumb?file=${encodeURIComponent(file.path)}`}
                                      alt={file.name}
                                      loading="lazy"
                                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                                    />
                                  )}
                                  {kind === 'video' && (
                                    isAndroid ? (
                                      <img
                                        src={`/api/thumb?file=${encodeURIComponent(file.path)}`}
                                        alt={file.name}
                                        loading="lazy"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <video
                                        src={`/api/preview?file=${encodeURIComponent(file.path)}#t=0.5`}
                                        preload="metadata"
                                        muted
                                        playsInline
                                        className="w-full h-full object-cover pointer-events-none"
                                      />
                                    )
                                  )}
                                  {kind === 'audio' && (
                                    <div className="flex flex-col items-center gap-1.5 text-[#6DA2FF]">
                                      <Icons.Play className="w-7 h-7" />
                                      <span className="text-[11px] font-mono text-[#9BA3B4]">AUDIO</span>
                                    </div>
                                  )}
                                  {kind === 'other' && (
                                    <div className="flex flex-col items-center gap-1.5 text-[#8E95A5]">
                                      <Icons.File className="w-7 h-7" />
                                      <span className="text-[10px] font-mono uppercase text-[#6B7280]">
                                        {file.name.split('.').pop()}
                                      </span>
                                    </div>
                                  )}

                                  {/* Video Play Overlay */}
                                  {kind === 'video' && (
                                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                      <div className="w-10 h-10 rounded-full bg-black/65 backdrop-blur-sm border border-white/20 flex items-center justify-center text-white shadow-lg">
                                        <Icons.Play className="w-4 h-4 ml-0.5" />
                                      </div>
                                    </div>
                                  )}

                                  {/* Top-Left Selection Checkbox */}
                                  <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); toggleFileSelection(file.path); }}
                                    className={`absolute top-2 left-2 w-7 h-7 rounded-full flex items-center justify-center border transition-all shadow ${
                                      isSelected
                                        ? 'bg-[#4D8EFF] border-[#4D8EFF] text-white'
                                        : 'bg-black/60 border-white/40 text-transparent hover:border-white'
                                    }`}
                                    title={isSelected ? 'Deselect file' : 'Select file'}
                                  >
                                    <Icons.Check className="w-3.5 h-3.5" />
                                  </button>

                                  {/* Top-Right Direct Preview / Zoom Button for media */}
                                  {kind !== 'other' && (
                                    <button
                                      type="button"
                                      onClick={(e) => { e.stopPropagation(); openPreview(file); }}
                                      className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 border border-white/20 text-white/90 hover:bg-black/80 flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                                      title="Preview full size"
                                    >
                                      <Icons.Eye className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>

                                {/* Footer Info + Quick Download */}
                                <div className="p-2.5 flex items-center justify-between gap-2 bg-[#14171F]">
                                  <div className="min-w-0">
                                    <div className="text-sm sm:text-xs font-medium text-[#E5E7EB] truncate">{file.name}</div>
                                    <div className="text-[13px] sm:text-[11px] font-mono text-[#7F8799] tabular-nums">{formatBytes(file.size)}</div>
                                  </div>
                                  <a
                                    href={`/api/download?file=${encodeURIComponent(file.path)}`}
                                    onClick={e => e.stopPropagation()}
                                    className="p-2 sm:p-1.5 rounded-lg recessed-well text-[#CBD2DF] hover:text-white flex-shrink-0"
                                    title="Download"
                                  >
                                    <Icons.Download className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                                  </a>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="divide-y divide-[#1A1D26]">
                      {files.map((file, idx) => {
                        const isSelected = !file.isDrive && selectedFiles.includes(file.path);
                        const kind = !file.isDirectory ? getMediaKind(file.name) : 'other';
                        return (
                        <div
                          key={idx}
                          onClick={() => {
                            if (file.isDirectory) {
                              fetchFiles(file.path);
                            } else {
                              toggleFileSelection(file.path);
                            }
                          }}
                          className={`px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 sm:gap-4 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#4D8EFF]/10 hover:bg-[#4D8EFF]/15'
                              : file.isDirectory
                                ? 'hover:bg-[#171A22]'
                                : 'hover:bg-[#151820]'
                          }`}
                        >
                          <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
                            {!file.isDrive ? (
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); toggleFileSelection(file.path); }}
                                className={`w-5 h-5 sm:w-4 sm:h-4 rounded border flex items-center justify-center flex-shrink-0 transition-colors ${
                                  isSelected
                                    ? 'bg-[#4D8EFF] border-[#4D8EFF] text-white'
                                    : 'border-[#384052] bg-[#0B0C10] hover:border-[#4D8EFF]'
                                }`}
                                title={file.isDirectory ? 'Select folder' : 'Select file'}
                              >
                                {isSelected && <Icons.Check className="w-3.5 h-3.5 sm:w-3 sm:h-3" />}
                              </button>
                            ) : (
                              <span className="w-5 sm:w-4 flex-shrink-0" />
                            )}

                            {/* Thumbnail for Photos/Videos in List View */}
                            {!file.isDirectory && kind === 'image' ? (
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); openPreview(file); }}
                                className="w-11 h-11 sm:w-10 sm:h-10 rounded-lg overflow-hidden recessed-well flex-shrink-0 border border-[#262B38] hover:border-[#4D8EFF] transition-colors"
                                title="Click to preview photo"
                              >
                                <img
                                  src={`/api/thumb?file=${encodeURIComponent(file.path)}`}
                                  alt={file.name}
                                  loading="lazy"
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            ) : !file.isDirectory && kind === 'video' ? (
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); openPreview(file); }}
                                className="w-11 h-11 sm:w-10 sm:h-10 rounded-lg overflow-hidden recessed-well flex-shrink-0 border border-[#262B38] hover:border-[#4D8EFF] relative flex items-center justify-center text-[#6DA2FF] transition-colors"
                                title="Click to preview video"
                              >
                                {status?.platform === 'android' ? (
                                  <img src={`/api/thumb?file=${encodeURIComponent(file.path)}`} alt={file.name} loading="lazy" className="w-full h-full object-cover opacity-80" />
                                ) : null}
                                <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-white">
                                  <Icons.Play className="w-4 h-4" />
                                </span>
                              </button>
                            ) : (
                              <div className={`w-11 h-11 sm:w-10 sm:h-10 rounded-lg recessed-well flex items-center justify-center flex-shrink-0 ${
                                file.isDrive ? 'text-[#4D8EFF]' : file.isDirectory ? 'text-[#6DA2FF]' : 'text-[#8E95A5]'
                              }`}>
                                {file.isDrive ? <Icons.Drive className="w-5 h-5 sm:w-4 sm:h-4" /> : file.isDirectory ? <Icons.Folder className="w-5 h-5 sm:w-4 sm:h-4" /> : <Icons.File className="w-5 h-5 sm:w-4 sm:h-4" />}
                              </div>
                            )}

                            <div className="min-w-0">
                              <div className={`text-[15px] sm:text-sm truncate ${file.isDirectory ? 'font-semibold text-[#F4F5F7]' : 'font-medium text-[#D1D6E0]'}`}>
                                {file.name}
                              </div>
                              <div className="text-[13px] sm:text-xs text-[#6B7280] font-mono tabular-nums mt-0.5">
                                {file.isDirectory ? (file.isDrive ? 'Local drive' : 'Folder') : formatBytes(file.size)}
                                {file.mtime && ` · ${new Date(file.mtime).toLocaleDateString()}`}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 flex-shrink-0" onClick={e => e.stopPropagation()}>
                            {!file.isDirectory && kind !== 'other' && (
                              <button
                                onClick={() => openPreview(file)}
                                className="p-2.5 sm:p-2 rounded-lg bay-surface hover:border-[#4D8EFF]/60 text-[#CBD2DF] hover:text-[#6DA2FF] transition-colors"
                                title="Preview media"
                              >
                                <Icons.Eye className="w-4 h-4" />
                              </button>
                            )}
                            {!file.isDirectory && (
                              <a
                                href={`/api/download?file=${encodeURIComponent(file.path)}`}
                                className="p-2.5 sm:p-2 rounded-lg bay-surface hover:border-[#3A4154] text-[#CBD2DF] hover:text-white transition-colors"
                                title="Download file"
                              >
                                <Icons.Download className="w-4 h-4" />
                              </a>
                            )}
                            {!file.isDrive && (
                              <button
                                onClick={() => deleteFile(file.path, file.name)}
                                className="p-2.5 sm:p-2 rounded-lg bay-surface hover:border-[#EF4444]/40 text-[#8E95A5] hover:text-[#F87171] transition-colors"
                                title="Delete item"
                              >
                                <Icons.Trash className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2.5: DUAL-PANE FTP CLIENT (com.litesapp.ftpclient reference) */}
            {activeTab === 'client' && (
              <div className="space-y-5">
                {sharedQueueCount > 0 && (
                  <section className="p-4 sm:p-5 rounded-2xl border border-[#4D8EFF]/40 bg-[#4D8EFF]/10 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bay-surface flex items-center justify-center text-[#6DA2FF] flex-shrink-0">
                        <Icons.Image className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#F4F5F7]">
                          {sharedQueueCount} item(s) shared from Gallery &amp; pre-selected
                        </div>
                        <p className="text-xs text-[#9BA3B4] mt-0.5 leading-relaxed">
                          Connect to your PC/phone server below (or tap Scan QR), then press <span className="text-[#F4F5F7] font-medium">Upload &rarr; Remote</span> in the Local Phone pane.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      {sharedQueueDir && clientLocalDir !== sharedQueueDir && (
                        <button
                          type="button"
                          onClick={loadSharedGalleryQueue}
                          className="px-3 py-1.5 rounded-xl bg-[#4D8EFF] hover:bg-[#629BFF] text-xs font-semibold text-white transition-colors"
                        >
                          Open shared items
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={clearSharedGalleryQueue}
                        className="px-3 py-1.5 rounded-xl bay-surface text-xs font-medium text-[#CBD2DF] hover:text-white transition-colors"
                      >
                        Clear queue
                      </button>
                    </div>
                  </section>
                )}

                {/* Connection Bar & Saved Profiles */}
                <section className="p-4 sm:p-6 rounded-3xl panel-surface space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="text-xl sm:text-lg font-bold text-[#F4F5F7]">Remote FTP &amp; FTPS Client</h2>
                        <span className={`text-[13px] sm:text-[11px] px-2.5 py-0.5 rounded-full font-medium bay-surface flex items-center gap-1.5 ${
                          clientStatus.connected ? 'text-[#34DF8A]' : 'text-[#8E95A5]'
                        }`}>
                          <span className={`w-2 h-2 sm:w-1.5 sm:h-1.5 rounded-full ${clientStatus.connected ? 'bg-[#28D17C]' : 'bg-[#6B7280]'}`} />
                          <span>{clientStatus.connected ? `Connected to ${clientStatus.host}:${clientStatus.port}` : 'Disconnected'}</span>
                        </span>
                      </div>
                      <p className="text-[15px] sm:text-xs text-[#9BA3B4] sm:text-[#7F8799] mt-1 sm:mt-0.5 leading-relaxed">
                        Connect outward to another phone, laptop, NAS, or FTPS server with dual-pane transfers.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <motion.button
                        whileTap={{ scale: 0.96 }}
                        type="button"
                        onClick={() => {
                          setQrScanError('');
                          setQrScanOpen(true);
                        }}
                        className="px-4 py-2 sm:px-3.5 sm:py-1.5 rounded-xl bg-[#4D8EFF] hover:bg-[#629BFF] text-sm sm:text-xs font-semibold text-white flex items-center gap-1.5 shadow-sm transition-colors"
                      >
                        <Icons.QrCode className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        <span>Scan QR</span>
                      </motion.button>
                      <button
                        type="button"
                        onClick={() => {
                          const cfg = { ...clientForm, name: 'This Device (Test)', host: '127.0.0.1', port: status?.port || 2121, protocol: 'ftp', user: 'anonymous', password: '' };
                          setClientForm(cfg);
                          connectFtpClient(cfg);
                        }}
                        className="px-3.5 py-2 sm:px-3 sm:py-1.5 rounded-xl bay-surface hover:border-[#4D8EFF]/60 text-sm sm:text-xs font-medium text-[#CBD2DF] hover:text-white transition-colors"
                      >
                        Quick connect localhost
                      </button>
                      {clientStatus.connected && (
                        <button
                          type="button"
                          onClick={disconnectFtpClient}
                          className="px-3.5 py-2 sm:px-3 sm:py-1.5 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/30 text-sm sm:text-xs font-semibold text-[#F87171] hover:bg-[#EF4444]/25 transition-colors"
                        >
                          Disconnect
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Remote Standby Actionable Hint */}
                  {remoteStandbyHint && !clientStatus.connected && (
                    <div className="p-3.5 rounded-2xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm sm:text-xs font-semibold text-[#FCD34D]">
                          Phone FTP server ({remoteStandbyHint.host}) is in Standby
                        </div>
                        <p className="text-xs text-[#CBD2DF] mt-0.5">
                          Tap <span className="font-semibold text-white">Start server</span> on your phone first{remoteStandbyHint.canRemoteStart ? ', or start it directly from here.' : '.'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {remoteStandbyHint.canRemoteStart && (
                          <button
                            type="button"
                            onClick={startRemoteAndConnect}
                            disabled={clientConnecting}
                            className="px-3.5 py-2 sm:py-1.5 rounded-xl bg-[#4D8EFF] hover:bg-[#629BFF] text-xs font-semibold text-white disabled:opacity-50 transition-colors"
                          >
                            {clientConnecting ? 'Starting...' : 'Start Phone FTP & Connect'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => connectFtpClient(remoteStandbyHint.cfg)}
                          disabled={clientConnecting}
                          className="px-3 py-2 sm:py-1.5 rounded-xl bay-surface text-xs font-medium text-[#E5E7EB] hover:border-[#4D8EFF] transition-colors"
                        >
                          Retry
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Reconnect Last Peer + Nearby Auto-Discovered Devices + Saved Profiles */}
                  {(lastPeer?.host || peers.length > 0 || clientProfiles.length > 0) && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {!clientStatus.connected && lastPeer?.host && (
                        <button
                          onClick={() => {
                            const cfg = { ...clientForm, ...lastPeer };
                            setClientForm(cfg);
                            connectFtpClient(cfg);
                          }}
                          disabled={clientConnecting}
                          className="px-3 py-1.5 rounded-xl bg-[#28D17C]/15 border border-[#28D17C]/40 text-xs font-semibold text-[#28D17C] hover:bg-[#28D17C]/25 flex items-center gap-1.5 transition-colors disabled:opacity-50"
                          title={`Reconnect to last device (${lastPeer.host}:${lastPeer.port})`}
                        >
                          <Icons.Refresh className="w-3.5 h-3.5" />
                          <span>Reconnect: {lastPeer.name || lastPeer.host} ({lastPeer.port})</span>
                        </button>
                      )}
                      {peers.map((peer, idx) => (
                        <button
                          key={`peer-${idx}`}
                          onClick={() => {
                            const icon = (peer.platform === 'ios' || peer.platform === 'android') ? 'phone' : 'laptop';
                            const cfg = { name: peer.name, protocol: 'ftp', host: peer.host, port: peer.port, user: 'anonymous', password: '', icon };
                            setClientForm(cfg);
                            connectFtpClient(cfg);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-[#4D8EFF]/15 border border-[#4D8EFF]/40 text-xs font-medium text-[#6DA2FF] hover:text-white flex items-center gap-1.5 transition-colors"
                        >
                          {renderDeviceIcon(peer.platform, peer.name, 'w-3.5 h-3.5')}
                          <span>{peer.name} ({peer.host})</span>
                        </button>
                      ))}
                      {clientProfiles.map((prof) => (
                        <div key={prof.id} className="inline-flex items-center rounded-xl bay-surface overflow-hidden">
                          <button
                            onClick={() => {
                              setClientForm(prof);
                              connectFtpClient(prof);
                            }}
                            className="px-3 py-1.5 text-xs font-medium text-[#E5E7EB] hover:text-[#6DA2FF] flex items-center gap-1.5 transition-colors"
                          >
                            <span className="text-[#4D8EFF]">
                              {renderDeviceIcon(prof.icon, prof.name, 'w-3.5 h-3.5')}
                            </span>
                            <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-[#0B0C10] text-[#6DA2FF]">
                              {prof.protocol}
                            </span>
                            <span>{prof.name || prof.host}</span>
                          </button>
                          <button
                            onClick={() => deleteClientProfile(prof.id)}
                            className="px-2 py-1.5 text-[#6B7280] hover:text-[#F87171] border-l border-[#262B38]"
                            title="Delete saved profile"
                          >
                            <Icons.Close className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Connection Inputs */}
                  <div className="grid grid-cols-2 sm:grid-cols-6 lg:grid-cols-12 gap-3 sm:gap-2.5 items-end">
                    <div className="col-span-2 sm:col-span-3 lg:col-span-2">
                      <label className="block text-sm sm:text-[11px] font-medium text-[#8E95A5] mb-1">Device &amp; Protocol</label>
                      <div className="flex gap-1.5">
                        <select
                          value={clientForm.icon || 'laptop'}
                          onChange={(e) => setClientForm({ ...clientForm, icon: e.target.value })}
                          className="recessed-well rounded-xl px-2 py-2.5 sm:py-2 text-[15px] sm:text-xs text-[#F4F5F7] focus:outline-none focus:border-[#4D8EFF]"
                          title="Device Icon"
                        >
                          <option value="laptop" className="bg-[#12141A]">Laptop</option>
                          <option value="phone" className="bg-[#12141A]">Phone</option>
                          <option value="server" className="bg-[#12141A]">Server</option>
                        </select>
                        <select
                          value={clientForm.protocol}
                          onChange={(e) => setClientForm({ ...clientForm, protocol: e.target.value })}
                          className="flex-1 recessed-well rounded-xl px-2.5 py-2.5 sm:py-2 text-[15px] sm:text-xs text-[#F4F5F7] focus:outline-none focus:border-[#4D8EFF]"
                        >
                          <option value="ftp" className="bg-[#12141A]">FTP</option>
                          <option value="ftps" className="bg-[#12141A]">FTPS</option>
                        </select>
                      </div>
                    </div>
                    <div className="col-span-1 sm:col-span-2 lg:col-span-3">
                      <label className="block text-sm sm:text-[11px] font-medium text-[#8E95A5] mb-1">Host IP</label>
                      <input
                        type="text"
                        placeholder="192.168.43.1"
                        value={clientForm.host}
                        onChange={(e) => setClientForm({ ...clientForm, host: e.target.value })}
                        className="w-full recessed-well rounded-xl px-3 py-2.5 sm:py-2 text-[15px] sm:text-xs font-mono text-[#F4F5F7] focus:outline-none focus:border-[#4D8EFF]"
                      />
                    </div>
                    <div className="col-span-1 sm:col-span-2 lg:col-span-1">
                      <label className="block text-sm sm:text-[11px] font-medium text-[#8E95A5] mb-1">Port</label>
                      <input
                        type="number"
                        value={clientForm.port}
                        onChange={(e) => setClientForm({ ...clientForm, port: e.target.value })}
                        className="w-full recessed-well rounded-xl px-3 py-2.5 sm:py-2 text-[15px] sm:text-xs font-mono text-[#F4F5F7] focus:outline-none focus:border-[#4D8EFF]"
                      />
                    </div>
                    <div className="col-span-1 sm:col-span-2 lg:col-span-2">
                      <label className="block text-sm sm:text-[11px] font-medium text-[#8E95A5] mb-1">Username</label>
                      <input
                        type="text"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        value={clientForm.user}
                        onChange={(e) => setClientForm({ ...clientForm, user: e.target.value })}
                        className="w-full recessed-well rounded-xl px-3 py-2.5 sm:py-2 text-[15px] sm:text-xs text-[#F4F5F7] focus:outline-none focus:border-[#4D8EFF]"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-2 lg:col-span-2">
                      <label className="block text-sm sm:text-[11px] font-medium text-[#8E95A5] mb-1">Password</label>
                      <div className="relative">
                        <input
                          type={showClientPass ? 'text' : 'password'}
                          placeholder="Optional for anonymous"
                          autoComplete="off"
                          value={clientForm.password}
                          onChange={(e) => setClientForm({ ...clientForm, password: e.target.value })}
                          className="w-full recessed-well rounded-xl pl-3 pr-9 py-2.5 sm:py-2 text-[15px] sm:text-xs text-[#F4F5F7] focus:outline-none focus:border-[#4D8EFF]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowClientPass(p => !p)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#7F8799] hover:text-[#F4F5F7]"
                          title={showClientPass ? 'Hide password' : 'Show password'}
                        >
                          <Icons.Eye className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="col-span-2 sm:col-span-2 lg:col-span-2 flex gap-2">
                      <motion.button
                        whileTap={{ scale: 0.97 }}
                        type="button"
                        disabled={clientConnecting}
                        onClick={() => connectFtpClient()}
                        className="flex-1 py-2.5 sm:py-2 px-3 rounded-xl bg-[#F4F5F7] hover:bg-white text-[15px] sm:text-xs font-semibold text-[#090A0D] transition-colors disabled:opacity-50"
                      >
                        {clientConnecting ? 'Connecting...' : 'Connect'}
                      </motion.button>
                      <button
                        type="button"
                        onClick={saveClientProfile}
                        className="px-4 py-2.5 sm:px-3 sm:py-2 rounded-xl bay-surface hover:border-[#4D8EFF]/60 text-[15px] sm:text-xs font-medium text-[#CBD2DF] hover:text-white transition-colors"
                        title="Save server profile locally"
                      >
                        Save
                      </button>
                    </div>
                  </div>

                  {/* Unified Single Batch Transfer Progress Bar */}
                  <AnimatePresence>
                    {(clientTransferBusy || clientStatus.transfer) && (() => {
                      const tr = clientStatus.transfer;
                      const isUpload = (tr?.direction || 'upload') === 'upload';
                      const batchTotal = tr?.batchTotal || tr?.total || 0;
                      const batchLoaded = tr?.batchLoaded ?? tr?.loaded ?? 0;
                      const remaining = tr?.remainingBytes ?? Math.max(0, batchTotal - batchLoaded);
                      const pct = batchTotal > 0 ? Math.min(100, Math.round((batchLoaded / batchTotal) * 100)) : 0;
                      return (
                        <motion.div
                          initial={{ opacity: 0, y: -6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          className="p-3.5 rounded-2xl recessed-well border-[#4D8EFF]/40 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="px-2 py-0.5 rounded bg-[#4D8EFF]/15 text-[#6DA2FF] font-semibold flex-shrink-0">
                                {isUpload ? 'Uploading' : 'Downloading'}
                              </span>
                              {tr?.totalFiles > 0 && (
                                <span className="px-2 py-0.5 rounded bay-surface font-mono text-[#CBD2DF] tabular-nums flex-shrink-0">
                                  {tr.fileIndex || 1} / {tr.totalFiles} {tr.totalFiles === 1 ? 'file' : 'files'}
                                </span>
                              )}
                              <span className="font-semibold text-[#F4F5F7] truncate">
                                {tr?.fileName || 'Preparing batch transfer...'}
                              </span>
                            </div>
                            <span className="font-mono text-[#6DA2FF] font-semibold tabular-nums flex-shrink-0">
                              {tr ? `${formatBytes(tr.speedBps)}/s` : 'Starting...'}
                            </span>
                          </div>
                          <div className="w-full h-2.5 bg-[#12141A] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#4D8EFF] rounded-full transition-all duration-150 relative overflow-hidden"
                              style={{ width: `${batchTotal > 0 ? Math.max(4, pct) : 25}%` }}
                            >
                              <div className="absolute inset-0 bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.4),transparent)] shimmer-bar" />
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#9BA3B4] tabular-nums">
                            <span>
                              {isUpload ? 'Uploaded' : 'Downloaded'}: <span className="text-[#F4F5F7] font-semibold">{formatBytes(batchLoaded)}</span> / <span className="text-[#CBD2DF]">{formatBytes(batchTotal)}</span> ({pct}%)
                            </span>
                            <span>
                              Remaining: <span className="text-[#6DA2FF] font-semibold">{formatBytes(remaining)}</span>
                            </span>
                          </div>
                        </motion.div>
                      );
                    })()}
                  </AnimatePresence>
                </section>

                {/* Mobile Pane Switcher */}
                <div className="flex items-center justify-between gap-2 lg:hidden">
                  <span className="text-sm font-medium text-[#8E95A5]">Workspace view</span>
                  <div className="flex recessed-well p-1 rounded-xl text-sm">
                    {[
                      { id: 'remote', label: 'Remote' },
                      { id: 'local', label: 'Local' },
                      { id: 'split', label: 'Both' }
                    ].map(m => (
                      <button
                        key={m.id}
                        onClick={() => setClientPaneView(m.id)}
                        className={`px-3.5 py-1.5 rounded-lg font-medium transition-colors ${
                          clientPaneView === m.id ? 'bay-surface text-[#F4F5F7]' : 'text-[#7F8799]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Dual-Pane Explorer: Local Device <-> Remote FTP Server */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* LEFT PANE: LOCAL DEVICE */}
                  {(clientPaneView === 'split' || clientPaneView === 'local') && (
                    <section className="rounded-2xl panel-surface overflow-hidden flex flex-col">
                      <div className="p-4 border-b border-[#1E222D] flex flex-wrap items-center justify-between gap-2 bg-[#101218]">
                        <div className="min-w-0">
                          <div className="text-sm sm:text-xs font-semibold text-[#F4F5F7] flex items-center gap-2">
                            <Icons.Laptop className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#28D17C]" />
                            <span>Local device</span>
                          </div>
                          <div className="text-[13px] sm:text-[11px] font-mono text-[#7F8799] truncate max-w-xs mt-0.5">
                            {clientLocalDir}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => fetchClientLocalFiles('DRIVES')}
                            className="px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-lg bay-surface text-[13px] sm:text-[11px] text-[#CBD2DF] hover:text-white"
                          >
                            Drives
                          </button>
                          <button
                            onClick={() => fetchClientLocalFiles(clientLocalDir)}
                            className="p-2 sm:p-1.5 rounded-lg bay-surface text-[#9BA3B4] hover:text-white"
                            title="Refresh local pane"
                          >
                            <Icons.Refresh className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Local Batch Selection & Upload Action Bar */}
                      {(clientLocalSelectable.length > 0 || clientLocalSelected.length > 0) && (
                        <div className={`px-4 py-2.5 sm:py-2 border-b border-[#1E222D] flex flex-wrap items-center justify-between gap-2 ${
                          clientLocalSelected.length > 0 ? 'bg-[#4D8EFF]/10' : 'bg-[#0E1016]'
                        }`}>
                          <button
                            type="button"
                            onClick={() => {
                              if (clientLocalSelected.length === clientLocalSelectable.length) {
                                setClientLocalSelected([]);
                              } else {
                                setClientLocalSelected(clientLocalSelectable.map(f => f.path));
                              }
                            }}
                            className="flex items-center gap-2 text-sm sm:text-xs font-medium text-[#F4F5F7] hover:text-white"
                          >
                            <span className={`w-5 h-5 sm:w-4 sm:h-4 rounded border flex items-center justify-center transition-colors ${
                              clientLocalSelectable.length > 0 && clientLocalSelected.length === clientLocalSelectable.length
                                ? 'bg-[#4D8EFF] border-[#4D8EFF] text-white'
                                : clientLocalSelected.length > 0
                                  ? 'bg-[#4D8EFF]/30 border-[#4D8EFF] text-white'
                                  : 'border-[#384052] bg-[#090A0D]'
                            }`}>
                              {clientLocalSelected.length > 0 && <Icons.Check className="w-3.5 h-3.5 sm:w-3 sm:h-3" />}
                            </span>
                            <span>
                              {clientLocalSelected.length > 0
                                ? `${clientLocalSelected.length} ${clientLocalSelected.length === 1 ? 'item' : 'items'}`
                                : `Select all (${clientLocalSelectable.length})`}
                            </span>
                            {clientLocalSelected.length > 0 && clientLocalSelectedBytes > 0 && (
                              <span className="font-mono text-[13px] sm:text-[11px] px-2 py-0.5 rounded-md recessed-well text-[#6DA2FF] tabular-nums">
                                {formatBytes(clientLocalSelectedBytes)}
                              </span>
                            )}
                          </button>
                          {clientLocalSelected.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                disabled={clientTransferBusy || !clientStatus.connected}
                                onClick={() => transferSelectedClientFiles('upload')}
                                className="px-3.5 py-1.5 sm:px-3 sm:py-1 rounded-lg bg-[#4D8EFF] hover:bg-[#629BFF] disabled:opacity-50 text-sm sm:text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
                              >
                                <Icons.Upload className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                                <span>Upload ({clientLocalSelected.length})</span>
                              </button>
                              <button
                                disabled={clientTransferBusy}
                                onClick={deleteSelectedClientLocal}
                                className="px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/35 hover:bg-[#EF4444]/25 disabled:opacity-50 text-sm sm:text-xs font-semibold text-[#F87171] flex items-center gap-1 whitespace-nowrap"
                              >
                                <Icons.Trash className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                                <span>Delete ({clientLocalSelected.length})</span>
                              </button>
                              <button
                                onClick={() => setClientLocalSelected([])}
                                className="text-sm sm:text-xs text-[#9BA3B4] hover:text-white px-2"
                              >
                                Clear
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {clientLocalParent && (
                        <button
                          onClick={() => fetchClientLocalFiles(clientLocalParent)}
                          className="px-4 py-3 sm:py-2.5 flex items-center gap-2 text-sm sm:text-xs font-mono text-[#6DA2FF] hover:bg-[#171A22] border-b border-[#1E222D] text-left"
                        >
                          <Icons.ArrowUp className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          <span>.. Parent folder</span>
                        </button>
                      )}

                      <div className="divide-y divide-[#1A1D26] max-h-[26rem] overflow-y-auto custom-scrollbar flex-1">
                        {clientLocalLoading ? (
                          <div className="p-10 text-center text-sm sm:text-xs text-[#7F8799]">Loading local files...</div>
                        ) : clientLocalFiles.length === 0 ? (
                          <div className="p-10 text-center text-sm sm:text-xs text-[#7F8799]">Empty folder</div>
                        ) : (
                          clientLocalFiles.map((file, idx) => {
                            const canSelect = !file.isDrive;
                            const selected = canSelect && clientLocalSelected.includes(file.path);
                            const toggleLocal = () => setClientLocalSelected(prev =>
                              prev.includes(file.path) ? prev.filter(p => p !== file.path) : [...prev, file.path]
                            );
                            return (
                              <div
                                key={idx}
                                onClick={() => {
                                  if (file.isDirectory) {
                                    fetchClientLocalFiles(file.path);
                                  } else {
                                    toggleLocal();
                                  }
                                }}
                                className={`px-4 py-3 sm:py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                                  selected ? 'bg-[#4D8EFF]/10' : 'hover:bg-[#171A22]'
                                }`}
                              >
                                <div className="flex items-center gap-3 sm:gap-2.5 min-w-0">
                                  {canSelect ? (
                                    <button
                                      type="button"
                                      onClick={(e) => { e.stopPropagation(); toggleLocal(); }}
                                      className={`w-5 h-5 sm:w-4 sm:h-4 rounded border flex items-center justify-center flex-shrink-0 transition-colors ${
                                        selected ? 'bg-[#4D8EFF] border-[#4D8EFF] text-white' : 'border-[#384052] bg-[#0B0C10] hover:border-[#4D8EFF]'
                                      }`}
                                      title={file.isDirectory ? 'Select folder' : 'Select file'}
                                    >
                                      {selected && <Icons.Check className="w-3.5 h-3.5 sm:w-3 sm:h-3" />}
                                    </button>
                                  ) : (
                                    <span className="w-5 sm:w-4 flex-shrink-0" />
                                  )}
                                  <span className="text-[#6DA2FF] flex-shrink-0">
                                    {file.isDrive ? <Icons.Drive className="w-4 h-4" /> : file.isDirectory ? <Icons.Folder className="w-4 h-4" /> : <Icons.File className="w-4 h-4 text-[#8E95A5]" />}
                                  </span>
                                  <span className="text-[15px] sm:text-sm text-[#E5E7EB] truncate">{file.name}</span>
                                </div>
                                <span className="text-[13px] sm:text-[11px] font-mono text-[#6B7280] tabular-nums flex-shrink-0">
                                  {file.isDirectory ? 'Folder' : formatBytes(file.size)}
                                </span>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </section>
                  )}

                  {/* RIGHT PANE: REMOTE FTP SERVER */}
                  {(clientPaneView === 'split' || clientPaneView === 'remote') && (
                    <section className="rounded-2xl panel-surface overflow-hidden flex flex-col">
                      <div className="p-4 border-b border-[#1E222D] flex flex-wrap items-center justify-between gap-2 bg-[#101218]">
                        <div className="min-w-0">
                          <div className="text-sm sm:text-xs font-semibold text-[#F4F5F7] flex items-center gap-2">
                            <Icons.Transceiver className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#4D8EFF]" />
                            <span>{clientStatus.connected ? `Remote (${clientStatus.host})` : 'Remote FTP server'}</span>
                          </div>
                          <div className="text-[13px] sm:text-[11px] font-mono text-[#6DA2FF] truncate max-w-xs mt-0.5">
                            {clientStatus.connected ? remoteDir : 'Not connected'}
                          </div>
                        </div>

                        {clientStatus.connected && (
                          <div className="flex items-center gap-1.5">
                            {isDesktopLocalHost && (
                              <button
                                onClick={() => openInNativeExplorer('remote')}
                                className="px-2.5 py-1.5 sm:px-2 sm:py-1 rounded-lg bay-surface hover:border-[#4D8EFF] text-[13px] sm:text-[11px] text-[#6DA2FF] hover:text-white flex items-center gap-1 transition-colors"
                                title={nativeExplorerLabel}
                              >
                                <Icons.Folder className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">{status?.platform === 'darwin' ? 'Finder' : 'Explorer'}</span>
                              </button>
                            )}
                            <button
                              onClick={() => setShowHiddenFiles(v => !v)}
                              className={`px-2.5 py-1.5 sm:px-2 sm:py-1 rounded-lg text-[13px] sm:text-[11px] transition-colors ${
                                showHiddenFiles ? 'bg-[#4D8EFF]/20 text-[#6DA2FF] border border-[#4D8EFF]/40' : 'bay-surface text-[#8E95A5] hover:text-white'
                              }`}
                              title="Toggle hidden dotfiles"
                            >
                              .hidden
                            </button>
                            <button
                              onClick={createRemoteFolder}
                              className="p-2 sm:p-1.5 rounded-lg bay-surface text-[#9BA3B4] hover:text-white"
                              title="Create folder on remote server"
                            >
                              <Icons.FolderPlus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                            <button
                              onClick={() => fetchRemoteFiles(remoteDir)}
                              className="p-2 sm:p-1.5 rounded-lg bay-surface text-[#9BA3B4] hover:text-white"
                              title="Refresh remote pane"
                            >
                              <Icons.Refresh className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Remote Batch Selection & Download Action Bar */}
                      {clientStatus.connected && (remoteSelectable.length > 0 || remoteSelected.length > 0) && (
                        <div className={`px-4 py-2.5 sm:py-2 border-b border-[#1E222D] flex flex-wrap items-center justify-between gap-2 ${
                          remoteSelected.length > 0 ? 'bg-[#28D17C]/10' : 'bg-[#0E1016]'
                        }`}>
                          <button
                            type="button"
                            onClick={() => {
                              if (remoteSelected.length === remoteSelectable.length) {
                                setRemoteSelected([]);
                              } else {
                                setRemoteSelected(remoteSelectable.map(f => f.path));
                              }
                            }}
                            className="flex items-center gap-2 text-sm sm:text-xs font-medium text-[#F4F5F7] hover:text-white"
                          >
                            <span className={`w-5 h-5 sm:w-4 sm:h-4 rounded border flex items-center justify-center transition-colors ${
                              remoteSelectable.length > 0 && remoteSelected.length === remoteSelectable.length
                                ? 'bg-[#28D17C] border-[#28D17C] text-[#090A0D]'
                                : remoteSelected.length > 0
                                  ? 'bg-[#28D17C]/30 border-[#28D17C] text-white'
                                  : 'border-[#384052] bg-[#090A0D]'
                            }`}>
                              {remoteSelected.length > 0 && <Icons.Check className="w-3.5 h-3.5 sm:w-3 sm:h-3" />}
                            </span>
                            <span>
                              {remoteSelected.length > 0
                                ? `${remoteSelected.length} ${remoteSelected.length === 1 ? 'item' : 'items'}`
                                : `Select all (${remoteSelectable.length})`}
                            </span>
                            {remoteSelected.length > 0 && remoteSelectedBytes > 0 && (
                              <span className="font-mono text-[13px] sm:text-[11px] px-2 py-0.5 rounded-md recessed-well text-[#34DF8A] tabular-nums">
                                {formatBytes(remoteSelectedBytes)}
                              </span>
                            )}
                          </button>
                          {remoteSelected.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                disabled={clientTransferBusy}
                                onClick={() => transferSelectedClientFiles('download')}
                                className="px-3.5 py-1.5 sm:px-3 sm:py-1 rounded-lg bg-[#28D17C] hover:bg-[#34DF8A] disabled:opacity-50 text-sm sm:text-xs font-semibold text-[#090A0D] flex items-center gap-1.5 whitespace-nowrap"
                              >
                                <Icons.Download className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                                <span>Save ({remoteSelected.length})</span>
                              </button>
                              <button
                                disabled={clientTransferBusy}
                                onClick={deleteSelectedClientRemote}
                                className="px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/35 hover:bg-[#EF4444]/25 disabled:opacity-50 text-sm sm:text-xs font-semibold text-[#F87171] flex items-center gap-1 whitespace-nowrap"
                              >
                                <Icons.Trash className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                                <span>Delete ({remoteSelected.length})</span>
                              </button>
                              <button
                                onClick={() => setRemoteSelected([])}
                                className="text-sm sm:text-xs text-[#9BA3B4] hover:text-white px-2"
                              >
                                Clear
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {clientStatus.connected && remoteParent !== null && (
                        <button
                          onClick={() => fetchRemoteFiles(remoteParent || '/')}
                          className="px-4 py-3 sm:py-2.5 flex items-center gap-2 text-sm sm:text-xs font-mono text-[#6DA2FF] hover:bg-[#171A22] border-b border-[#1E222D] text-left"
                        >
                          <Icons.ArrowUp className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          <span>.. Parent folder</span>
                        </button>
                      )}

                      <div className="divide-y divide-[#1A1D26] max-h-[26rem] overflow-y-auto custom-scrollbar flex-1">
                        {!clientStatus.connected ? (
                          <div className="p-10 text-center space-y-2">
                            <p className="text-[15px] sm:text-xs font-medium text-[#CBD2DF]">Enter host IP above and tap Connect</p>
                            <p className="text-sm sm:text-[11px] text-[#7F8799] leading-relaxed">
                              Supports standard FTP, FTPS (TLS), Android WiFi FTP servers, routers, and PCs.
                            </p>
                          </div>
                        ) : remoteLoading ? (
                          <div className="p-10 text-center text-sm sm:text-xs text-[#7F8799]">Listing remote directory...</div>
                        ) : remoteFiles.filter(f => showHiddenFiles || !f.name.startsWith('.')).length === 0 ? (
                          <div className="p-10 text-center text-sm sm:text-xs text-[#7F8799]">Remote directory is empty</div>
                        ) : (
                          remoteFiles
                            .filter(f => showHiddenFiles || !f.name.startsWith('.'))
                            .map((file, idx) => {
                              const canSelect = !isProtectedRemoteDrive(file);
                              const selected = canSelect && remoteSelected.includes(file.path);
                              const kind = !file.isDirectory ? getMediaKind(file.name) : 'other';
                              const toggleRemote = () => setRemoteSelected(prev =>
                                prev.includes(file.path) ? prev.filter(p => p !== file.path) : [...prev, file.path]
                              );
                              return (
                                <div
                                  key={idx}
                                  onClick={() => {
                                    if (file.isDirectory) {
                                      fetchRemoteFiles(file.path);
                                    } else {
                                      toggleRemote();
                                    }
                                  }}
                                  className={`px-4 py-3 sm:py-2.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                    selected ? 'bg-[#28D17C]/10' : 'hover:bg-[#171A22]'
                                  }`}
                                >
                                  <div className="flex items-center gap-3 sm:gap-2.5 min-w-0">
                                    {canSelect ? (
                                      <button
                                        type="button"
                                        onClick={(e) => { e.stopPropagation(); toggleRemote(); }}
                                        className={`w-5 h-5 sm:w-4 sm:h-4 rounded border flex items-center justify-center flex-shrink-0 transition-colors ${
                                          selected ? 'bg-[#28D17C] border-[#28D17C] text-[#090A0D]' : 'border-[#384052] bg-[#0B0C10] hover:border-[#28D17C]'
                                        }`}
                                        title={file.isDirectory ? 'Select folder' : 'Select file'}
                                      >
                                        {selected && <Icons.Check className="w-3.5 h-3.5 sm:w-3 sm:h-3" />}
                                      </button>
                                    ) : (
                                      <span className="w-5 sm:w-4 flex-shrink-0" />
                                    )}
                                    <span className="text-[#6DA2FF] flex-shrink-0">
                                      {file.isDirectory ? <Icons.Folder className="w-4 h-4" /> : <Icons.File className="w-4 h-4 text-[#8E95A5]" />}
                                    </span>
                                    <div className="min-w-0">
                                      <div className="text-[15px] sm:text-sm text-[#E5E7EB] truncate">{file.name}</div>
                                      <div className="text-[13px] sm:text-[11px] font-mono text-[#6B7280] tabular-nums">
                                        {file.isDirectory ? file.permissions : `${formatBytes(file.size)} · ${file.dateStr}`}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1.5 sm:gap-1 flex-shrink-0" onClick={e => e.stopPropagation()}>
                                    {!file.isDirectory && kind !== 'other' && (
                                      <button
                                        onClick={() => setPreviewFile({ ...file, kind, isRemote: true })}
                                        className="p-2 sm:p-1.5 rounded-lg bay-surface text-[#CBD2DF] hover:text-[#6DA2FF]"
                                        title="Preview remote media"
                                      >
                                        <Icons.Eye className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                                      </button>
                                    )}
                                    <button
                                      onClick={() => renameRemoteItem(file)}
                                      className="p-2 sm:p-1.5 rounded-lg bay-surface text-[#8E95A5] hover:text-white"
                                      title="Rename"
                                    >
                                      <Icons.Edit className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                                    </button>
                                    <button
                                      onClick={() => deleteRemoteItem(file)}
                                      className="p-2 sm:p-1.5 rounded-lg bay-surface text-[#8E95A5] hover:text-[#F87171]"
                                      title="Delete"
                                    >
                                      <Icons.Trash className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })
                        )}
                      </div>
                    </section>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: LIVE ACTIVITY LOGS */}
            {activeTab === 'logs' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 sm:w-8 sm:h-8 rounded-xl bay-surface flex items-center justify-center text-[#4D8EFF]">
                      <Icons.Terminal className="w-5 h-5 sm:w-4 sm:h-4" />
                    </div>
                    <div>
                      <h3 className="text-base sm:text-sm font-semibold text-[#F4F5F7]">Protocol activity stream</h3>
                      <p className="text-sm sm:text-xs text-[#7F8799]">Live control and data commands across connected devices</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setLogs([])}
                    className="px-3.5 py-2 sm:px-3 sm:py-1.5 rounded-xl bay-surface hover:border-[#3A4154] text-sm sm:text-xs font-medium text-[#9BA3B4] hover:text-[#F4F5F7] transition-colors flex-shrink-0"
                  >
                    Clear stream
                  </button>
                </div>

                <div
                  ref={logContainerRef}
                  className="h-[26rem] rounded-2xl recessed-well p-4 font-mono text-[13px] sm:text-xs overflow-y-auto custom-scrollbar space-y-2 sm:space-y-1.5"
                >
                  {logs.length === 0 ? (
                    <div className="text-[#565D6D] py-8 text-center">Waiting for incoming FTP commands...</div>
                  ) : (
                    logs.map((log, idx) => (
                      <div key={idx} className="flex items-start gap-2.5 leading-relaxed">
                        <span className="text-[#565D6D] select-none tabular-nums">[{log.timestamp}]</span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold flex-shrink-0 ${
                          log.direction === 'IN' ? 'bg-[#4D8EFF]/15 text-[#6DA2FF]' :
                          log.direction === 'OUT' ? 'bg-[#28D17C]/15 text-[#34DF8A]' :
                          'bg-[#EF4444]/15 text-[#F87171]'
                        }`}>
                          {log.direction}
                        </span>
                        <span className="text-[#D1D6E0] break-all">
                          {log.command && <strong className="text-[#FBBF24] font-semibold mr-1.5">{log.command}</strong>}
                          {log.argument && <span className="text-[#CBD2DF] mr-2">{log.argument}</span>}
                          {log.code && <span className="text-[#34DF8A] font-semibold mr-1.5">{log.code}</span>}
                          {log.message && <span className="text-[#9BA3B4]">{log.message}</span>}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: CONFIGURATION */}
            {activeTab === 'settings' && (
              <div className="max-w-2xl mx-auto p-5 sm:p-8 rounded-3xl panel-surface">
                <div className="mb-6">
                  <h3 className="text-xl sm:text-lg font-bold text-[#F4F5F7]">Server configuration</h3>
                  <p className="text-[15px] sm:text-xs text-[#9BA3B4] sm:text-[#7F8799] mt-1">Adjust port bindings, credentials, and transfer permissions.</p>
                </div>
                <form onSubmit={saveSettings} className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm sm:text-xs font-medium text-[#9BA3B4] mb-1.5">FTP port</label>
                      <input
                        type="number"
                        value={settings.port}
                        onChange={(e) => setSettings({ ...settings, port: e.target.value })}
                        className="w-full recessed-well rounded-xl px-3.5 py-2.5 text-[15px] sm:text-sm font-mono text-[#F4F5F7] focus:outline-none focus:border-[#4D8EFF]"
                      />
                      <p className="text-[13px] sm:text-[11px] text-[#6B7280] mt-1.5">Ports above 1024 work without admin elevation.</p>
                    </div>
                    <div>
                      <label className="block text-sm sm:text-xs font-medium text-[#9BA3B4] mb-1.5">Default startup folder</label>
                      <input
                        type="text"
                        value={settings.rootDir}
                        onChange={(e) => setSettings({ ...settings, rootDir: e.target.value })}
                        className="w-full recessed-well rounded-xl px-3.5 py-2.5 text-[15px] sm:text-sm font-mono text-[#F4F5F7] focus:outline-none focus:border-[#4D8EFF]"
                      />
                      <p className="text-[13px] sm:text-[11px] text-[#6B7280] mt-1.5">Fallback path when multi-drive mode is disabled.</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm sm:text-xs font-medium text-[#9BA3B4] mb-1.5">Username</label>
                      <input
                        type="text"
                        value={settings.user}
                        onChange={(e) => setSettings({ ...settings, user: e.target.value })}
                        className="w-full recessed-well rounded-xl px-3.5 py-2.5 text-[15px] sm:text-sm text-[#F4F5F7] focus:outline-none focus:border-[#4D8EFF]"
                      />
                    </div>
                    <div>
                      <label className="block text-sm sm:text-xs font-medium text-[#9BA3B4] mb-1.5">Password</label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          placeholder={status?.hasPassword ? 'Saved (type new to change)' : 'Enter login password'}
                          value={settings.password}
                          onChange={(e) => setSettings({ ...settings, password: e.target.value })}
                          autoComplete="new-password"
                          className="w-full recessed-well rounded-xl pl-3.5 pr-10 py-2.5 text-[15px] sm:text-sm text-[#F4F5F7] focus:outline-none focus:border-[#4D8EFF]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(p => !p)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 sm:p-1 rounded-lg text-[#7F8799] hover:text-[#F4F5F7]"
                          title={showPassword ? 'Hide password' : 'Show password'}
                        >
                          <Icons.Eye className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-[13px] sm:text-[11px] text-[#6B7280] mt-1.5">
                        {status?.anonymous
                          ? 'Turn off "Allow anonymous login" below to require this password for remote devices.'
                          : 'Password login active for both FTP and remote Phone Web access.'}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 space-y-3 border-t border-[#1E222D]">
                    <div
                      onClick={() => setSettings({ ...settings, anonymous: !settings.anonymous })}
                      className="flex items-center justify-between p-4 sm:p-3.5 rounded-xl bay-surface cursor-pointer"
                    >
                      <div>
                        <div className="text-base sm:text-sm font-medium text-[#F4F5F7]">Allow anonymous login</div>
                        <div className="text-sm sm:text-xs text-[#7F8799]">Recommended for trusted home Wi-Fi networks</div>
                      </div>
                      <button
                        type="button"
                        className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${settings.anonymous ? 'bg-[#4D8EFF]' : 'bg-[#252A36]'}`}
                      >
                        <span className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${settings.anonymous ? 'translate-x-4' : 'translate-x-0'}`} />
                      </button>
                    </div>

                    <div
                      onClick={() => setSettings({ ...settings, readOnly: !settings.readOnly })}
                      className="flex items-center justify-between p-4 sm:p-3.5 rounded-xl bay-surface cursor-pointer"
                    >
                      <div>
                        <div className="text-base sm:text-sm font-medium text-[#F4F5F7]">Read-only mode</div>
                        <div className="text-sm sm:text-xs text-[#7F8799]">Block uploads, edits, and deletions from remote clients</div>
                      </div>
                      <button
                        type="button"
                        className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${settings.readOnly ? 'bg-[#4D8EFF]' : 'bg-[#252A36]'}`}
                      >
                        <span className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${settings.readOnly ? 'translate-x-4' : 'translate-x-0'}`} />
                      </button>
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      className="w-full py-3 bg-[#F4F5F7] hover:bg-white text-[#090A0D] text-[15px] sm:text-sm font-semibold rounded-xl transition-colors"
                    >
                      Save and apply changes
                    </button>
                  </div>
                </form>
              </div>
            )}
            </>
            )}
          </main>

          {/* Floating Transfer Pill (Visible across non-file tabs during active uploads) */}
          <AnimatePresence>
            {uploadState && activeTab !== 'files' && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                onClick={() => setActiveTab('files')}
                className="fixed bottom-5 right-5 z-40 max-w-xs w-full p-4 panel-surface border-[#4D8EFF]/40 rounded-2xl space-y-2.5 cursor-pointer hover:border-[#4D8EFF] transition-colors"
                title="Open Files & Drives"
              >
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-semibold text-[#F4F5F7] truncate">
                    {uploadState.batchTotal > 1 ? `[${uploadState.batchIndex}/${uploadState.batchTotal}] ` : ''}{uploadState.fileName}
                  </span>
                  <span className="font-mono text-[#6DA2FF] font-semibold tabular-nums flex-shrink-0">
                    {uploadState.speedStr}
                  </span>
                </div>
                <div className="w-full h-2 recessed-well rounded-full overflow-hidden p-0.5">
                  <div
                    className="h-full bg-[#4D8EFF] rounded-full transition-all duration-150 relative overflow-hidden"
                    style={{
                      width: `${Math.max(
                        2,
                        uploadState.batchTotal > 1 && uploadState.overallTotal > 0
                          ? Math.min(100, Math.round((uploadState.overallLoaded / uploadState.overallTotal) * 100))
                          : uploadState.percent
                      )}%`
                    }}
                  >
                    {uploadState.status === 'uploading' && (
                      <div className="absolute inset-0 bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.4),transparent)] shimmer-bar" />
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-[#8E95A5] tabular-nums">
                  <span>
                    {uploadState.batchTotal > 1 && uploadState.overallTotal > 0
                      ? `${Math.min(100, Math.round((uploadState.overallLoaded / uploadState.overallTotal) * 100))}% (${formatBytes(uploadState.overallLoaded)} / ${formatBytes(uploadState.overallTotal)})`
                      : `${uploadState.percent}% (${formatBytes(uploadState.loaded)} / ${formatBytes(uploadState.total)})`}
                  </span>
                  <span>
                    {uploadState.batchTotal > 1 && uploadState.overallTotal > 0
                      ? `Left: ${formatBytes(Math.max(0, uploadState.overallTotal - uploadState.overallLoaded))}`
                      : uploadState.etaStr}
                  </span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Non-blocking Toast */}
          <AnimatePresence>
            {toast && (
              <motion.div
                key={toast.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 16 }}
                className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bay-surface shadow-2xl flex items-center gap-2 text-xs font-medium text-[#F4F5F7]"
              >
                <span className={`w-2 h-2 rounded-full ${
                  toast.tone === 'success' ? 'bg-[#28D17C]' :
                  toast.tone === 'error' ? 'bg-[#EF4444]' : 'bg-[#4D8EFF]'
                }`} />
                <span>{toast.message}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Full-Screen Media Lightbox Preview Modal (Photos, Videos, Audio) */}
          <AnimatePresence>
            {previewFile && (
              <div
                onClick={() => setPreviewFile(null)}
                className="fixed inset-0 z-50 flex flex-col bg-black/90 backdrop-blur-md"
              >
                {/* Top Toolbar */}
                <div
                  onClick={e => e.stopPropagation()}
                  className="px-4 sm:px-6 py-3.5 border-b border-[#1E222D] bg-[#090A0D]/80 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#F4F5F7] truncate">{previewFile.name}</div>
                    <div className="text-xs font-mono text-[#7F8799] tabular-nums">{formatBytes(previewFile.size)}</div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {previewFile.isRemote ? (
                      <button
                        onClick={() => setRemoteSelected(prev =>
                          prev.includes(previewFile.path) ? prev.filter(p => p !== previewFile.path) : [...prev, previewFile.path]
                        )}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                          remoteSelected.includes(previewFile.path)
                            ? 'bg-[#28D17C] text-[#090A0D]'
                            : 'bay-surface text-[#E5E7EB] hover:border-[#28D17C]'
                        }`}
                      >
                        <Icons.Check className="w-3.5 h-3.5" />
                        <span>{remoteSelected.includes(previewFile.path) ? 'Selected' : 'Select'}</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => toggleFileSelection(previewFile.path)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                          selectedFiles.includes(previewFile.path)
                            ? 'bg-[#4D8EFF] text-white'
                            : 'bay-surface text-[#E5E7EB] hover:border-[#4D8EFF]'
                        }`}
                      >
                        <Icons.Check className="w-3.5 h-3.5" />
                        <span>{selectedFiles.includes(previewFile.path) ? 'Selected' : 'Select'}</span>
                      </button>
                    )}
                    <a
                      href={previewFile.isRemote
                        ? `/api/client/preview?file=${encodeURIComponent(previewFile.path)}`
                        : `/api/download?file=${encodeURIComponent(previewFile.path)}`}
                      download={previewFile.name}
                      className="px-3 py-1.5 rounded-xl bg-[#F4F5F7] hover:bg-white text-xs font-semibold text-[#090A0D] flex items-center gap-1.5 transition-colors"
                    >
                      <Icons.Download className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Download</span>
                    </a>
                    <button
                      onClick={() => setPreviewFile(null)}
                      className="w-8 h-8 rounded-xl bay-surface text-[#9BA3B4] hover:text-white flex items-center justify-center"
                      title="Close preview"
                    >
                      <Icons.Close className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Media Stage */}
                <div
                  onClick={e => e.stopPropagation()}
                  className="flex-1 relative flex items-center justify-center p-4 sm:p-8 overflow-hidden"
                >
                  {!previewFile.isRemote && previewableFiles.length > 1 && (
                    <button
                      onClick={() => stepPreview(-1)}
                      className="absolute left-3 sm:left-6 z-10 w-10 h-10 rounded-full bay-surface hover:border-[#4D8EFF] text-white flex items-center justify-center shadow-xl"
                      title="Previous item"
                    >
                      <Icons.ChevronLeft className="w-5 h-5" />
                    </button>
                  )}

                  {previewFile.kind === 'image' && (
                    <img
                      src={previewFile.isRemote
                        ? `/api/client/preview?file=${encodeURIComponent(previewFile.path)}`
                        : `/api/preview?file=${encodeURIComponent(previewFile.path)}`}
                      alt={previewFile.name}
                      className="max-h-full max-w-full object-contain rounded-xl shadow-2xl"
                    />
                  )}
                  {previewFile.kind === 'video' && (
                    <video
                      key={previewFile.path}
                      src={previewFile.isRemote
                        ? `/api/client/preview?file=${encodeURIComponent(previewFile.path)}`
                        : `/api/preview?file=${encodeURIComponent(previewFile.path)}`}
                      controls
                      autoPlay
                      playsInline
                      className="max-h-full max-w-full rounded-xl shadow-2xl bg-black"
                    />
                  )}
                  {previewFile.kind === 'audio' && (
                    <div className="p-8 rounded-2xl panel-surface flex flex-col items-center gap-4 max-w-md w-full">
                      <div className="w-14 h-14 rounded-2xl recessed-well flex items-center justify-center text-[#4D8EFF]">
                        <Icons.Play className="w-6 h-6" />
                      </div>
                      <div className="text-sm font-semibold text-white text-center break-all">{previewFile.name}</div>
                      <audio
                        key={previewFile.path}
                        src={previewFile.isRemote
                          ? `/api/client/preview?file=${encodeURIComponent(previewFile.path)}`
                          : `/api/preview?file=${encodeURIComponent(previewFile.path)}`}
                        controls
                        autoPlay
                        className="w-full"
                      />
                    </div>
                  )}

                  {!previewFile.isRemote && previewableFiles.length > 1 && (
                    <button
                      onClick={() => stepPreview(1)}
                      className="absolute right-3 sm:right-6 z-10 w-10 h-10 rounded-full bay-surface hover:border-[#4D8EFF] text-white flex items-center justify-center shadow-xl"
                      title="Next item"
                    >
                      <Icons.ChevronRight className="w-5 h-5" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </AnimatePresence>

          {/* QR Code Pairing Modal */}
          <AnimatePresence>
            {qrModalOpen && (
              <div
                onClick={() => setQrModalOpen(false)}
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  onClick={e => e.stopPropagation()}
                  className="panel-surface p-6 rounded-3xl max-w-sm w-full text-center space-y-5"
                >
                  <div className="flex items-center justify-between">
                    <div className="text-left">
                      <h4 className="font-semibold text-lg sm:text-base text-[#F4F5F7]">Pair mobile device</h4>
                      <p className="text-sm sm:text-xs text-[#7F8799]">Scan on the same Wi-Fi network</p>
                    </div>
                    <button
                      onClick={() => setQrModalOpen(false)}
                      className="w-9 h-9 sm:w-8 sm:h-8 rounded-xl bay-surface text-[#8E95A5] hover:text-[#F4F5F7] flex items-center justify-center transition-colors"
                    >
                      <Icons.Close className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Protocol Switcher */}
                  <div className="flex recessed-well p-1 rounded-xl text-sm sm:text-xs">
                    <button
                      onClick={() => setQrType('web')}
                      className={`flex-1 py-2 sm:py-1.5 rounded-lg font-medium transition-colors ${
                        qrType === 'web'
                          ? 'bay-surface text-[#F4F5F7]'
                          : 'text-[#7F8799] hover:text-[#D1D6E0]'
                      }`}
                    >
                      Phone browser
                    </button>
                    <button
                      onClick={() => setQrType('ftp')}
                      className={`flex-1 py-2 sm:py-1.5 rounded-lg font-medium transition-colors ${
                        qrType === 'ftp'
                          ? 'bay-surface text-[#F4F5F7]'
                          : 'text-[#7F8799] hover:text-[#D1D6E0]'
                      }`}
                    >
                      FTP client app
                    </button>
                  </div>

                  <div className="p-3 bg-white rounded-2xl inline-block mx-auto shadow-xl">
                    <img
                      src={`/api/qr.svg?text=${encodeURIComponent(qrTargetUrl)}`}
                      alt="Scan QR Code"
                      className="w-48 h-48 block mx-auto"
                      loading="eager"
                    />
                  </div>

                  <div className="p-3 recessed-well rounded-xl flex items-center justify-between gap-2 text-left">
                    <p className="font-mono text-[13px] sm:text-xs text-[#6DA2FF] break-all">
                      {qrTargetUrl}
                    </p>
                    <button
                      onClick={() => copyText(qrTargetUrl, 'qr')}
                      className="p-2 sm:p-1.5 rounded-lg bay-surface text-[#9BA3B4] hover:text-white flex-shrink-0"
                      title="Copy URL"
                    >
                      {copiedKey === 'qr' ? <Icons.Check className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#28D17C]" /> : <Icons.Copy className="w-4 h-4 sm:w-3.5 sm:h-3.5" />}
                    </button>
                  </div>

                  <p className="text-sm sm:text-xs text-[#8E95A5] leading-relaxed">
                    {qrType === 'web'
                      ? 'Point your phone camera here to open the web file explorer in Chrome or Safari.'
                      : 'Scan or paste into MatrixWifi FTP Client, Solid Explorer, Cx File Explorer, or Windows File Explorer.'}
                  </p>

                  {qrType === 'ftp' && !status?.isRunning && (
                    <div className="p-3 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 flex items-center justify-between gap-2 text-left">
                      <span className="text-xs text-[#FCD34D] font-medium">
                        Server is in Standby — start it so other devices can connect.
                      </span>
                      <button
                        type="button"
                        onClick={toggleServer}
                        className="px-3 py-1.5 rounded-lg bg-[#4D8EFF] hover:bg-[#629BFF] text-xs font-semibold text-white whitespace-nowrap transition-colors"
                      >
                        Start server
                      </button>
                    </div>
                  )}
                </motion.div>
              </div>
            )}
          </AnimatePresence>

          {/* FTP Client QR Code Scanner Modal */}
          <AnimatePresence>
            {qrScanOpen && (
              <div
                onClick={() => { stopQrCamera(); setQrScanOpen(false); }}
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  onClick={e => e.stopPropagation()}
                  onPaste={handleQrPaste}
                  tabIndex={-1}
                  className="panel-surface p-5 sm:p-6 rounded-3xl max-w-md w-full space-y-4 outline-none"
                >
                  <div className="flex items-center justify-between">
                    <div className="text-left">
                      <h4 className="font-semibold text-lg sm:text-base text-[#F4F5F7]">Scan FTP QR code</h4>
                      <p className="text-sm sm:text-xs text-[#7F8799]">Point at the Server Hub QR on your other device</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => { stopQrCamera(); setQrScanOpen(false); }}
                      className="w-9 h-9 sm:w-8 sm:h-8 rounded-xl bay-surface text-[#8E95A5] hover:text-[#F4F5F7] flex items-center justify-center transition-colors"
                    >
                      <Icons.Close className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Live Camera Viewfinder */}
                  <div className="relative rounded-2xl overflow-hidden recessed-well aspect-square max-h-64 w-full flex items-center justify-center bg-[#090A0D]">
                    <video
                      ref={qrVideoRef}
                      playsInline
                      muted
                      autoPlay
                      className={`w-full h-full object-cover ${qrScanStatus === 'scanning' ? 'opacity-100' : 'opacity-0 pointer-events-none absolute inset-0'}`}
                    />
                    <canvas ref={qrCanvasRef} className="hidden" />

                    {/* Targeting Reticle Overlay when camera is active */}
                    {qrScanStatus === 'scanning' && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="w-44 h-44 relative">
                          <span className="absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-[#4D8EFF] rounded-tl-lg" />
                          <span className="absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-[#4D8EFF] rounded-tr-lg" />
                          <span className="absolute bottom-0 left-0 w-6 h-6 border-b-2 border-l-2 border-[#4D8EFF] rounded-bl-lg" />
                          <span className="absolute bottom-0 right-0 w-6 h-6 border-b-2 border-r-2 border-[#4D8EFF] rounded-br-lg" />
                        </div>
                      </div>
                    )}

                    {qrScanStatus !== 'scanning' && (
                      <div className="p-5 text-center space-y-3 z-10">
                        <div className="w-12 h-12 rounded-2xl bay-surface flex items-center justify-center text-[#4D8EFF] mx-auto">
                          <Icons.Camera className="w-6 h-6" />
                        </div>
                        <div className="space-y-1">
                          <div className="text-sm sm:text-xs font-semibold text-[#E5E7EB]">
                            {qrScanStatus === 'starting'
                              ? 'Starting camera...'
                              : qrScanStatus === 'decoding'
                                ? 'Reading QR code...'
                                : 'Scan via camera photo or image'}
                          </div>
                          <p className="text-[13px] sm:text-[11px] text-[#7F8799] leading-relaxed">
                            {qrScanError || 'Tap below to snap/pick a QR photo, press Ctrl+V to paste a QR screenshot, or paste the ftp:// URL below.'}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {qrScanError && qrScanStatus === 'scanning' && (
                    <div className="p-2.5 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/30 text-[13px] sm:text-[11px] text-[#F87171]">
                      {qrScanError}
                    </div>
                  )}

                  {/* Capture Photo / Pick Screenshot Fallback (works over plain LAN HTTP too) */}
                  <input
                    ref={qrFileInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleQrFileChange}
                    className="hidden"
                  />

                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      onClick={() => qrFileInputRef.current?.click()}
                      className="flex-1 py-3 sm:py-2.5 px-4 rounded-xl bg-[#F4F5F7] hover:bg-white text-sm sm:text-xs font-semibold text-[#090A0D] flex items-center justify-center gap-2 transition-colors"
                    >
                      <Icons.Camera className="w-4 h-4" />
                      <span>Take / Pick QR Photo</span>
                    </button>
                  </div>

                  {/* Quick Paste Link + Auto-Connect Toggle */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleQrDecodedText(qrManualInput);
                    }}
                    className="space-y-2.5 pt-1 border-t border-[#1E222D]"
                  >
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Or paste ftp://10.199.17.135:2121"
                        value={qrManualInput}
                        onChange={(e) => setQrManualInput(e.target.value)}
                        className="flex-1 recessed-well rounded-xl px-3 py-2.5 sm:py-2 text-sm sm:text-xs font-mono text-[#F4F5F7] focus:outline-none focus:border-[#4D8EFF]"
                      />
                      <button
                        type="submit"
                        disabled={!qrManualInput.trim()}
                        className="px-4 py-2.5 sm:px-3.5 sm:py-2 rounded-xl bay-surface hover:border-[#4D8EFF] text-sm sm:text-xs font-semibold text-[#E5E7EB] disabled:opacity-40 transition-colors"
                      >
                        Use
                      </button>
                    </div>
                    <label className="flex items-center justify-between text-sm sm:text-xs text-[#9BA3B4] cursor-pointer select-none">
                      <span>Connect automatically after scan</span>
                      <input
                        type="checkbox"
                        checked={qrScanAutoConnect}
                        onChange={(e) => setQrScanAutoConnect(e.target.checked)}
                        className="accent-[#4D8EFF] w-4 h-4 rounded"
                      />
                    </label>
                  </form>
                </motion.div>
              </div>
            )}
          </AnimatePresence>
        </div>
      );
    }

    ReactDOM.createRoot(document.getElementById('root')).render(<App />);
