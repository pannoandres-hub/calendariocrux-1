import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Bell,
  CalendarPlus,
  Download,
  FileDown,
  LogOut,
  Menu,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Share2,
  X,
} from 'lucide-react';
import {
  auth,
  BOOTSTRAP_OWNER_EMAIL,
  CASASUR_ADMIN_EMAILS,
  db,
  emailToMemberId,
  googleProvider,
  handleFirestoreError,
  LEGACY_OWNER_EMAIL,
  OperationType,
  testConnection,
} from './lib/firebase';
import {
  DEFAULT_CASASUR_EVENT_TYPES,
  DEFAULT_CASASUR_RESPONSIBLES,
  DEFAULT_CASASUR_SECTORS,
  DEFAULT_REMINDERS,
  MONTHS_ES,
  ROLE_META,
  STATUS_META,
  type CalendarEvent,
  type CalendarMember,
  type CalendarWorkspace,
  type EventStatus,
  type UserRole,
  type ViewMode,
} from './types/calendar';
import { SEED_EVENTS_2027 } from './data/seedEvents2027';
import { exportEventsToCsv, exportEventsToPdf } from './lib/exportUtils';
import { safeId, sanitizeEventPayload } from './lib/validation';
import { CalendarView } from './components/CalendarView';
import { BoardView } from './components/BoardView';
import { ListView } from './components/ListView';
import { EventDrawer } from './components/EventDrawer';
import { ShareModal } from './components/ShareModal';
import { CalendarModal, type CalendarFormValues } from './components/CalendarModal';
import { CalendarSidebar } from './components/CalendarSidebar';
import { WelcomeScreen } from './components/WelcomeScreen';
import { LegalModal, type LegalDocType } from './components/LegalModal';
import { EmailRemindersModal } from './components/EmailRemindersModal';
import { ErrorBoundary } from './components/ErrorBoundary';

const CASASUR_CAL_ID = 'casasur-2027';

function CruxWorkspaceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');
  const [sharedLinkCalId, setSharedLinkCalId] = useState<string | null>(null);
  const [sharedCalendar, setSharedCalendar] = useState<CalendarWorkspace | null>(null);

  // User's private & shared calendars
  const [ownedCalendars, setOwnedCalendars] = useState<CalendarWorkspace[]>([]);
  const [sharedCalendars, setSharedCalendars] = useState<CalendarWorkspace[]>([]);
  const [activeCalendarId, setActiveCalendarId] = useState<string | null>(null);
  const [loadingCalendars, setLoadingCalendars] = useState(false);

  // Active calendar's events & members
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [members, setMembers] = useState<CalendarMember[]>([]);
  const [myMember, setMyMember] = useState<CalendarMember | null>(null);
  const [accessDeniedMsg, setAccessDeniedMsg] = useState('');

  // UI view & filters
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('calendar');
  const [selectedMonth, setSelectedMonth] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterSector, setFilterSector] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<EventStatus | 'all'>('all');
  const [filterAssignee, setFilterAssignee] = useState<string>('all');

  // Modals & Drawers
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerIsNew, setDrawerIsNew] = useState(false);
  const [activeEvent, setActiveEvent] = useState<CalendarEvent | null>(null);
  const [shareTargetCal, setShareTargetCal] = useState<CalendarWorkspace | null>(null);
  const [calModalOpen, setCalModalOpen] = useState(false);
  const [editingCalendar, setEditingCalendar] = useState<CalendarWorkspace | null>(null);
  const [legalDoc, setLegalDoc] = useState<LegalDocType>(null);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3000);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shared = params.get('shared');
    if (shared && /^[a-zA-Z0-9_-]{1,128}$/.test(shared)) {
      setSharedLinkCalId(shared);
      setActiveCalendarId(shared);
    }
    testConnection();
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (u) setAuthError('');
    });
    return unsub;
  }, []);

  // All calendars visible to this user
  const allVisibleCalendars = useMemo(() => {
    const map = new Map<string, CalendarWorkspace>();
    for (const c of ownedCalendars) map.set(c.id, c);
    for (const c of sharedCalendars) {
      if (!map.has(c.id)) map.set(c.id, c);
    }
    if (sharedCalendar && !map.has(sharedCalendar.id)) {
      map.set(sharedCalendar.id, sharedCalendar);
    }
    return Array.from(map.values());
  }, [ownedCalendars, sharedCalendars, sharedCalendar]);

  const activeCalendar = useMemo(
    () => allVisibleCalendars.find((c) => c.id === activeCalendarId) || null,
    [allVisibleCalendars, activeCalendarId]
  );

  // Auto-select first visible calendar when activeCalendar disappears
  useEffect(() => {
    if (activeCalendarId && allVisibleCalendars.some((c) => c.id === activeCalendarId)) {
      return;
    }
    if (allVisibleCalendars.length > 0) {
      setActiveCalendarId(allVisibleCalendars[0].id);
    } else if (!sharedLinkCalId) {
      setActiveCalendarId(null);
    }
  }, [allVisibleCalendars, activeCalendarId, sharedLinkCalId]);

  // Reset filters when switching calendars
  useEffect(() => {
    setFilterCategory('all');
    setFilterSector('all');
    setFilterStatus('all');
    setFilterAssignee('all');
    setSearchQuery('');
  }, [activeCalendarId]);

  // Bootstrap & transfer CasaSur RRHH ownership to seleccion@casasurhotel.com with rrhh & rrhh2 as admins
  const ensureCasaSurCalendar = useCallback(async (signedUser: User) => {
    const email = (signedUser.email || '').toLowerCase();
    if (!signedUser.emailVerified) return;
    const isTargetOwner = email === BOOTSTRAP_OWNER_EMAIL;
    const isLegacyOwner = email === LEGACY_OWNER_EMAIL;
    if (!isTargetOwner && !isLegacyOwner) return;

    const calRef = doc(db, 'calendars', CASASUR_CAL_ID);
    try {
      const snap = await getDoc(calRef);

      if (!snap.exists()) {
        if (!isTargetOwner) return;
        const batch = writeBatch(db);
        batch.set(calRef, {
          name: 'CasaSur RRHH',
          description: 'Calendario Anual de RRHH 2027',
          year: 2027,
          color: '#4F46E5',
          ownerId: signedUser.uid,
          ownerEmail: BOOTSTRAP_OWNER_EMAIL,
          memberEmails: [...CASASUR_ADMIN_EMAILS],
          shareLinkEnabled: false,
          seeded: false,
          sectors: DEFAULT_CASASUR_SECTORS,
          responsibles: DEFAULT_CASASUR_RESPONSIBLES,
          eventTypes: DEFAULT_CASASUR_EVENT_TYPES,
          highSeasonMonths: [2, 10],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        for (const adminEmail of CASASUR_ADMIN_EMAILS) {
          const mId = emailToMemberId(adminEmail);
          batch.set(doc(db, `calendars/${CASASUR_CAL_ID}/members`, mId), {
            email: adminEmail,
            displayName: adminEmail === 'rrhh@casasurhotel.com' ? 'RRHH CasaSur' : 'RRHH 2 CasaSur',
            role: 'editor',
            area: 'RRHH',
            invitedBy: signedUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } else {
        const data = snap.data() as Record<string, unknown>;
        const currentOwnerEmail = String(data.ownerEmail || '').toLowerCase();
        const existingMemberEmails = Array.isArray(data.memberEmails)
          ? (data.memberEmails as string[]).map((m) => String(m).toLowerCase())
          : [];

        // Transferencia única desde el propietario original hacia seleccion@casasurhotel.com
        if (isLegacyOwner && currentOwnerEmail !== BOOTSTRAP_OWNER_EMAIL) {
          const mergedEmails = Array.from(
            new Set([
              ...existingMemberEmails,
              BOOTSTRAP_OWNER_EMAIL,
              ...CASASUR_ADMIN_EMAILS,
            ])
          ).slice(0, 50);

          const batch = writeBatch(db);
          batch.update(calRef, {
            name: 'CasaSur RRHH',
            description: 'Calendario Anual de RRHH 2027',
            year: 2027,
            color: (typeof data.color === 'string' && data.color) || '#4F46E5',
            ownerEmail: BOOTSTRAP_OWNER_EMAIL,
            memberEmails: mergedEmails,
            sectors: Array.isArray(data.sectors) ? data.sectors : DEFAULT_CASASUR_SECTORS,
            responsibles: Array.isArray(data.responsibles)
              ? data.responsibles
              : DEFAULT_CASASUR_RESPONSIBLES,
            eventTypes: Array.isArray(data.eventTypes)
              ? data.eventTypes
              : DEFAULT_CASASUR_EVENT_TYPES,
            highSeasonMonths: Array.isArray(data.highSeasonMonths)
              ? data.highSeasonMonths
              : [2, 10],
            updatedAt: serverTimestamp(),
          });

          for (const adminEmail of CASASUR_ADMIN_EMAILS) {
            const mId = emailToMemberId(adminEmail);
            const mRef = doc(db, `calendars/${CASASUR_CAL_ID}/members`, mId);
            const mSnap = await getDoc(mRef);
            if (!mSnap.exists()) {
              batch.set(mRef, {
                email: adminEmail,
                displayName:
                  adminEmail === 'rrhh@casasurhotel.com' ? 'RRHH CasaSur' : 'RRHH 2 CasaSur',
                role: 'editor',
                area: 'RRHH',
                invitedBy: signedUser.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          }
          await batch.commit();
          showToast(
            'Propiedad de «CasaSur RRHH» transferida a seleccion@casasurhotel.com y compartida con RRHH.'
          );
          return;
        }

        // Cuando seleccion@casasurhotel.com ingresa por primera vez, reclama su ownerId
        if (isTargetOwner && currentOwnerEmail === BOOTSTRAP_OWNER_EMAIL && data.ownerId !== signedUser.uid) {
          const cleanedMembers = Array.from(
            new Set([
              ...existingMemberEmails.filter((e) => e !== BOOTSTRAP_OWNER_EMAIL),
              ...CASASUR_ADMIN_EMAILS,
            ])
          ).slice(0, 50);

          const batch = writeBatch(db);
          batch.update(calRef, {
            ownerId: signedUser.uid,
            memberEmails: cleanedMembers,
            updatedAt: serverTimestamp(),
          });
          for (const adminEmail of CASASUR_ADMIN_EMAILS) {
            const mId = emailToMemberId(adminEmail);
            const mRef = doc(db, `calendars/${CASASUR_CAL_ID}/members`, mId);
            const mSnap = await getDoc(mRef);
            if (!mSnap.exists()) {
              batch.set(mRef, {
                email: adminEmail,
                displayName:
                  adminEmail === 'rrhh@casasurhotel.com' ? 'RRHH CasaSur' : 'RRHH 2 CasaSur',
                role: 'editor',
                area: 'RRHH',
                invitedBy: signedUser.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          }
          await batch.commit();
        }
      }

      // Seed 34 events once if not yet seeded (for target owner)
      if (isTargetOwner) {
        const fresh = await getDoc(calRef);
        const freshData = fresh.data() as Record<string, unknown> | undefined;
        if (freshData && freshData.seeded !== true) {
          const batch = writeBatch(db);
          for (const ev of SEED_EVENTS_2027) {
            const evRef = doc(db, `calendars/${CASASUR_CAL_ID}/events`, ev.id);
            const sanitized = sanitizeEventPayload(ev);
            batch.set(evRef, {
              ...sanitized,
              createdBy: signedUser.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          batch.update(calRef, {
            seeded: true,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
          showToast('Calendario «CasaSur RRHH» listo con sus 34 actividades.');
        }
      }
    } catch (err) {
      console.warn('Error configurando propiedad de CasaSur RRHH:', err);
    }
  }, [showToast]);

  // Listen to owned & shared calendars strictly scoped to the signed-in user
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setOwnedCalendars([]);
      setSharedCalendars([]);
      return;
    }

    let unsubOwnedUid: (() => void) | undefined;
    let unsubOwnedEmail: (() => void) | undefined;
    let unsubShared: (() => void) | undefined;
    let cancelled = false;
    const myEmail = (user.email || '').toLowerCase();
    let uidOwned: CalendarWorkspace[] = [];
    let emailOwned: CalendarWorkspace[] = [];

    const mergeOwned = () => {
      const map = new Map<string, CalendarWorkspace>();
      for (const c of uidOwned) map.set(c.id, c);
      for (const c of emailOwned) map.set(c.id, c);
      setOwnedCalendars(Array.from(map.values()));
    };

    const init = async () => {
      setLoadingCalendars(true);
      await ensureCasaSurCalendar(user);
      if (cancelled) return;

      const qOwned = query(
        collection(db, 'calendars'),
        where('ownerId', '==', user.uid),
        limit(50)
      );
      unsubOwnedUid = onSnapshot(
        qOwned,
        (snap) => {
          uidOwned = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CalendarWorkspace, 'id'>),
          }));
          mergeOwned();
          setLoadingCalendars(false);
        },
        (err) => {
          setLoadingCalendars(false);
          handleFirestoreError(err, OperationType.LIST, 'calendars (owned)');
        }
      );

      if (myEmail) {
        const qOwnedEmail = query(
          collection(db, 'calendars'),
          where('ownerEmail', '==', myEmail),
          limit(50)
        );
        unsubOwnedEmail = onSnapshot(
          qOwnedEmail,
          (snap) => {
            emailOwned = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<CalendarWorkspace, 'id'>),
            }));
            mergeOwned();
          },
          (err) => {
            console.warn('Error cargando calendarios por correo:', err.message);
          }
        );

        const qShared = query(
          collection(db, 'calendars'),
          where('memberEmails', 'array-contains', myEmail),
          limit(50)
        );
        unsubShared = onSnapshot(
          qShared,
          (snap) => {
            const list = snap.docs
              .map((d) => ({
                id: d.id,
                ...(d.data() as Omit<CalendarWorkspace, 'id'>),
              }))
              .filter(
                (c) =>
                  c.ownerId !== user.uid &&
                  c.ownerEmail.toLowerCase() !== myEmail
              );
            setSharedCalendars(list);
          },
          (err) => {
            console.warn('Error cargando calendarios compartidos:', err.message);
          }
        );
      }
    };

    init();

    return () => {
      cancelled = true;
      unsubOwnedUid?.();
      unsubOwnedEmail?.();
      unsubShared?.();
    };
  }, [authReady, user?.uid, ensureCasaSurCalendar]);

  // Listen to shared-link calendar if opened via ?shared=<id>
  useEffect(() => {
    if (!authReady || !sharedLinkCalId) {
      setSharedCalendar(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'calendars', sharedLinkCalId),
      (snap) => {
        if (snap.exists()) {
          setSharedCalendar({
            id: snap.id,
            ...(snap.data() as Omit<CalendarWorkspace, 'id'>),
          });
          setAccessDeniedMsg('');
        } else {
          setSharedCalendar(null);
        }
      },
      (err) => {
        if (err.code === 'permission-denied') {
          setAccessDeniedMsg('Este enlace compartido no existe o está desactivado.');
        }
      }
    );
    return unsub;
  }, [authReady, sharedLinkCalId]);

  // Determine role for the active calendar
  const isActiveOwner =
    Boolean(user && activeCalendar) &&
    (activeCalendar!.ownerId === user!.uid ||
      activeCalendar!.ownerEmail.toLowerCase() === (user!.email || '').toLowerCase());

  const userRole: UserRole = useMemo(() => {
    if (!user || !activeCalendar) return 'viewer';
    if (isActiveOwner) return 'owner';
    return myMember?.role || 'viewer';
  }, [user, activeCalendar, isActiveOwner, myMember?.role]);

  const isEditorOrOwner =
    Boolean(user && activeCalendar) &&
    (userRole === 'owner' || userRole === 'editor');

  const canComment =
    Boolean(user && activeCalendar) &&
    ['owner', 'editor', 'contributor', 'commenter'].includes(userRole);

  const canEditEvent = useCallback(
    (ev: CalendarEvent): boolean => {
      if (!user || !activeCalendar) return false;
      if (isEditorOrOwner) return true;
      if (userRole === 'contributor' && myMember) {
        const areaLower = (myMember.area || '').toLowerCase();
        const nameLower = (myMember.displayName || '').toLowerCase();
        return (
          (Boolean(areaLower) && ev.assignedTo.toLowerCase() === areaLower) ||
          (Boolean(nameLower) && ev.assignedTo.toLowerCase() === nameLower) ||
          (Boolean(myMember.area) && ev.mandatorySectors.includes(myMember.area))
        );
      }
      return false;
    },
    [user, activeCalendar, isEditorOrOwner, userRole, myMember]
  );

  // Listen to active calendar's own member doc (for non-owner RBAC)
  useEffect(() => {
    if (!authReady || !user || !user.email || !activeCalendarId || isActiveOwner) {
      setMyMember(null);
      return;
    }
    const mId = emailToMemberId(user.email);
    const mRef = doc(db, `calendars/${activeCalendarId}/members`, mId);
    const unsub = onSnapshot(
      mRef,
      (snap) => {
        if (snap.exists()) {
          setMyMember({
            id: snap.id,
            ...(snap.data() as Omit<CalendarMember, 'id'>),
          });
        } else {
          setMyMember(null);
        }
      },
      () => {
        setMyMember(null);
      }
    );
    return unsub;
  }, [authReady, user?.uid, activeCalendarId, isActiveOwner]);

  // Listen to active calendar's events
  useEffect(() => {
    if (!authReady || !activeCalendarId) {
      setEvents([]);
      return;
    }
    setLoadingEvents(true);
    setAccessDeniedMsg('');
    const eventsPath = `calendars/${activeCalendarId}/events`;
    const q = query(collection(db, eventsPath), limit(250));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setEvents(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CalendarEvent, 'id'>),
          }))
        );
        setLoadingEvents(false);
      },
      (err) => {
        setLoadingEvents(false);
        if (err.code === 'permission-denied') {
          setAccessDeniedMsg('No tenés acceso a los eventos de este calendario.');
          setEvents([]);
        } else {
          handleFirestoreError(err, OperationType.LIST, eventsPath);
        }
      }
    );
    return unsub;
  }, [authReady, activeCalendarId]);

  // Listen to members list ONLY for ShareModal target if owner/editor
  useEffect(() => {
    if (!authReady || !user || !shareTargetCal) {
      setMembers([]);
      return;
    }
    const targetIsOwner =
      shareTargetCal.ownerId === user.uid ||
      shareTargetCal.ownerEmail.toLowerCase() === (user.email || '').toLowerCase();
    if (!targetIsOwner && userRole !== 'editor') {
      setMembers([]);
      return;
    }
    const membersPath = `calendars/${shareTargetCal.id}/members`;
    const q = query(collection(db, membersPath), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMembers(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CalendarMember, 'id'>),
          }))
        );
      },
      (err) => {
        console.warn('Error cargando miembros:', err.message);
      }
    );
    return unsub;
  }, [authReady, user?.uid, shareTargetCal?.id, userRole]);

  // Keep shareTargetCal synced with live updates
  const liveShareTarget = useMemo(() => {
    if (!shareTargetCal) return null;
    return allVisibleCalendars.find((c) => c.id === shareTargetCal.id) || shareTargetCal;
  }, [shareTargetCal, allVisibleCalendars]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('No se pudo iniciar sesión con Google. Intentá nuevamente.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setOwnedCalendars([]);
    setSharedCalendars([]);
    setActiveCalendarId(null);
    setEvents([]);
    setMembers([]);
    setMyMember(null);
  };

  // Create or edit calendar
  const handleSaveCalendar = async (
    calendarId: string | null,
    values: CalendarFormValues
  ) => {
    if (!user || !user.email) return;
    if (!calendarId) {
      const newId = safeId('cal');
      const path = `calendars/${newId}`;
      try {
        await setDoc(doc(db, path), {
          name: values.name,
          description: values.description,
          year: values.year,
          color: values.color,
          ownerId: user.uid,
          ownerEmail: user.email.toLowerCase(),
          memberEmails: [],
          shareLinkEnabled: false,
          seeded: true,
          sectors: values.sectors,
          responsibles: values.responsibles,
          eventTypes: values.eventTypes,
          highSeasonMonths: values.highSeasonMonths,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setActiveCalendarId(newId);
        showToast(`Calendario «${values.name}» creado.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    } else {
      const path = `calendars/${calendarId}`;
      try {
        await updateDoc(doc(db, path), {
          name: values.name,
          description: values.description,
          year: values.year,
          color: values.color,
          sectors: values.sectors,
          responsibles: values.responsibles,
          eventTypes: values.eventTypes,
          highSeasonMonths: values.highSeasonMonths,
          updatedAt: serverTimestamp(),
        });
        showToast(`Calendario «${values.name}» actualizado.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    }
  };

  const handleDeleteCalendar = async (cal: CalendarWorkspace) => {
    if (!user) return;
    const path = `calendars/${cal.id}`;
    try {
      await deleteDoc(doc(db, path));
      if (activeCalendarId === cal.id) {
        setActiveCalendarId(null);
      }
      showToast(`Calendario «${cal.name}» eliminado.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  // Event CRUD
  const handleSaveEvent = async (
    eventId: string | null,
    rawData: Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>
  ) => {
    if (!user || !activeCalendar) return;
    const clean = sanitizeEventPayload(rawData);
    if (!eventId) {
      const newId = safeId('ev');
      const path = `calendars/${activeCalendar.id}/events/${newId}`;
      try {
        await setDoc(doc(db, path), {
          ...clean,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Evento creado.');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    } else {
      const path = `calendars/${activeCalendar.id}/events/${eventId}`;
      try {
        if (isEditorOrOwner) {
          await updateDoc(doc(db, path), {
            ...clean,
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, path), {
            status: clean.status,
            checklist: clean.checklist,
            location: clean.location,
            objectives: clean.objectives,
            description: clean.description,
            updatedAt: serverTimestamp(),
          });
        }
        showToast('Cambios guardados.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    }
  };

  const handleDuplicateEvent = async (ev: CalendarEvent) => {
    if (!isEditorOrOwner) return;
    await handleSaveEvent(null, {
      ...ev,
      title: `${ev.title} (Copia)`,
      order: ev.order + 1,
    });
  };

  const handleDeleteEvent = async (ev: CalendarEvent) => {
    if (!user || !activeCalendar || !isEditorOrOwner) return;
    const path = `calendars/${activeCalendar.id}/events/${ev.id}`;
    try {
      await deleteDoc(doc(db, path));
      showToast('Evento eliminado.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const handleMoveEventDate = async (
    ev: CalendarEvent,
    newDateStr: string,
    newMonth: number
  ) => {
    if (!activeCalendar || !isEditorOrOwner) return;
    const dayNum = Number(newDateStr.slice(8, 10));
    const newLabel = `${dayNum} de ${MONTHS_ES[newMonth].toLowerCase()} de ${activeCalendar.year}`;
    const path = `calendars/${activeCalendar.id}/events/${ev.id}`;
    try {
      await updateDoc(doc(db, path), {
        startDate: newDateStr,
        endDate: newDateStr,
        dateType: 'exact',
        dateLabel: newLabel,
        month: newMonth,
        updatedAt: serverTimestamp(),
      });
      showToast(`Movido al ${newLabel}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleMoveEventMonth = async (ev: CalendarEvent, newMonth: number) => {
    if (!activeCalendar || !isEditorOrOwner) return;
    const newStart = `${activeCalendar.year}-${String(newMonth + 1).padStart(2, '0')}-15`;
    const path = `calendars/${activeCalendar.id}/events/${ev.id}`;
    try {
      await updateDoc(doc(db, path), {
        month: newMonth,
        startDate: newStart,
        endDate: newStart,
        dateLabel: ev.dateLabel.includes('semana')
          ? ev.dateLabel.replace(/de [a-záéíóú]+/i, `de ${MONTHS_ES[newMonth].toLowerCase()}`)
          : `${MONTHS_ES[newMonth]} ${activeCalendar.year}`,
        updatedAt: serverTimestamp(),
      });
      showToast(`Movido a ${MONTHS_ES[newMonth]}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleQuickStatusChange = async (ev: CalendarEvent, status: EventStatus) => {
    if (!activeCalendar || !canEditEvent(ev) || !user) return;
    const path = `calendars/${activeCalendar.id}/events/${ev.id}`;
    try {
      await updateDoc(doc(db, path), {
        status,
        updatedAt: serverTimestamp(),
      });
      showToast(`Estado: ${STATUS_META[status].label}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  // Atomic RBAC sharing (updates both members subcollection & memberEmails array)
  const handleInviteMember = async (
    email: string,
    displayName: string,
    role: UserRole,
    area: string
  ) => {
    if (!user || !liveShareTarget) return;
    const cleanEmail = email.toLowerCase().trim().slice(0, 160);
    const mId = emailToMemberId(cleanEmail);
    const batch = writeBatch(db);
    const mRef = doc(db, `calendars/${liveShareTarget.id}/members`, mId);
    const calRef = doc(db, 'calendars', liveShareTarget.id);
    try {
      batch.set(mRef, {
        email: cleanEmail,
        displayName: displayName.trim().slice(0, 120),
        role,
        area: area.trim().slice(0, 80),
        invitedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(calRef, {
        memberEmails: arrayUnion(cleanEmail),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      showToast(`Compartido con ${cleanEmail} (${ROLE_META[role].label}).`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `calendars/${liveShareTarget.id}/members/${mId}`);
    }
  };

  const handleUpdateMemberRole = async (
    member: CalendarMember,
    role: UserRole,
    area: string
  ) => {
    if (!user || !liveShareTarget) return;
    const path = `calendars/${liveShareTarget.id}/members/${member.id}`;
    try {
      await updateDoc(doc(db, path), {
        role,
        area,
        updatedAt: serverTimestamp(),
      });
      showToast(`Rol actualizado para ${member.displayName}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleRemoveMember = async (member: CalendarMember) => {
    if (!user || !liveShareTarget) return;
    const batch = writeBatch(db);
    const mRef = doc(db, `calendars/${liveShareTarget.id}/members`, member.id);
    const calRef = doc(db, 'calendars', liveShareTarget.id);
    try {
      batch.delete(mRef);
      batch.update(calRef, {
        memberEmails: arrayRemove(member.email.toLowerCase()),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      showToast(`Acceso quitado a ${member.displayName}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `calendars/${liveShareTarget.id}/members/${member.id}`);
    }
  };

  const handleToggleShareLink = async (enabled: boolean) => {
    if (!user || !liveShareTarget) return;
    const path = `calendars/${liveShareTarget.id}`;
    try {
      await updateDoc(doc(db, path), {
        shareLinkEnabled: enabled,
        updatedAt: serverTimestamp(),
      });
      showToast(enabled ? 'Enlace de solo lectura activado.' : 'Enlace desactivado.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  // New event helper
  const openNewEvent = (month: number, dateStr = '') => {
    if (!activeCalendar) return;
    const start = dateStr || `${activeCalendar.year}-${String(month + 1).padStart(2, '0')}-15`;
    const defaultCat = activeCalendar.eventTypes?.[0]?.id || 'general';
    const defaultResp = activeCalendar.responsibles?.[0] || '';
    const draft: CalendarEvent = {
      id: 'new',
      title: '',
      category: defaultCat,
      month,
      dateType: dateStr ? 'exact' : 'week',
      startDate: start,
      endDate: start,
      dateLabel: dateStr
        ? `${Number(dateStr.slice(8, 10))} de ${MONTHS_ES[month].toLowerCase()} de ${activeCalendar.year}`
        : `Semana de ${MONTHS_ES[month].toLowerCase()}`,
      status: 'pendiente',
      presenter: '',
      mandatorySectors: [],
      openToAllNote: true,
      location: 'A definir',
      duration: '',
      objectives: '',
      description: '',
      assignedTo: defaultResp,
      checklist: [],
      reminders: [...DEFAULT_REMINDERS],
      order: events.filter((e) => e.month === month).length,
      createdBy: user?.uid || 'local',
    };
    setActiveEvent(draft);
    setDrawerIsNew(true);
    setDrawerOpen(true);
  };

  const openEventDetails = (ev: CalendarEvent) => {
    setActiveEvent(ev);
    setDrawerIsNew(false);
    setDrawerOpen(true);
  };

  // Dynamic filter lists
  const eventTypes = activeCalendar?.eventTypes || DEFAULT_CASASUR_EVENT_TYPES;
  const sectorOptions = useMemo(() => {
    const s = new Set<string>(activeCalendar?.sectors || []);
    for (const ev of events) ev.mandatorySectors.forEach((x) => s.add(x));
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'es'));
  }, [activeCalendar?.sectors, events]);

  const assigneeOptions = useMemo(() => {
    const s = new Set<string>(activeCalendar?.responsibles || []);
    for (const ev of events) if (ev.assignedTo) s.add(ev.assignedTo);
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'es'));
  }, [activeCalendar?.responsibles, events]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((ev) => {
      if (filterCategory !== 'all' && ev.category !== filterCategory) return false;
      if (filterStatus !== 'all' && ev.status !== filterStatus) return false;
      if (filterAssignee !== 'all' && ev.assignedTo !== filterAssignee) return false;
      if (filterSector !== 'all' && !ev.mandatorySectors.includes(filterSector)) return false;
      if (q) {
        const hay = `${ev.title} ${ev.presenter} ${ev.location} ${ev.assignedTo} ${ev.mandatorySectors.join(' ')} ${ev.dateLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [events, filterCategory, filterStatus, filterAssignee, filterSector, searchQuery]);

  const hasActiveFilters =
    filterCategory !== 'all' ||
    filterSector !== 'all' ||
    filterStatus !== 'all' ||
    filterAssignee !== 'all' ||
    searchQuery.trim().length > 0;

  const clearFilters = () => {
    setSearchQuery('');
    setFilterCategory('all');
    setFilterSector('all');
    setFilterStatus('all');
    setFilterAssignee('all');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F7FB] flex items-center justify-center">
        <div className="text-sm text-slate-500">Cargando Calendario Crux...</div>
      </div>
    );
  }

  if (!user && !sharedLinkCalId) {
    return (
      <WelcomeScreen
        onSignIn={handleGoogleSignIn}
        signingIn={signingIn}
        errorMsg={authError}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F7FB] text-slate-900 flex flex-col">
      {/* Minimal Modern Top Header */}
      <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 sm:px-5 flex items-center justify-between gap-4 no-print">
        <div className="flex items-center gap-3 min-w-0">
          {user && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir calendarios"
              className="lg:hidden p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-0.5 shrink-0" aria-hidden="true">
              <span className="w-2 h-2 rounded-[2px] bg-indigo-600" />
              <span className="w-2 h-2 rounded-[2px] bg-emerald-500" />
              <span className="w-2 h-2 rounded-[2px] bg-amber-400" />
            </div>
            <span className="text-base font-semibold tracking-tight text-slate-900 whitespace-nowrap">
              Calendario Crux
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <>
              <span className="hidden sm:inline text-xs text-slate-500 truncate max-w-[200px]">
                {user.displayName || user.email}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                title={`Cerrar sesión (${user.email})`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Salir</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleGoogleSignIn}
              className="px-3.5 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap"
            >
              Ingresar
            </button>
          )}
        </div>
      </header>

      {/* Main layout: Sidebar + Content */}
      <div className="flex-1 flex min-w-0">
        {user && (
          <CalendarSidebar
            ownedCalendars={ownedCalendars}
            sharedCalendars={sharedCalendars}
            activeCalendarId={activeCalendarId}
            onSelectCalendar={setActiveCalendarId}
            onCreateCalendar={() => {
              setEditingCalendar(null);
              setCalModalOpen(true);
            }}
            onEditCalendar={(cal) => {
              setEditingCalendar(cal);
              setCalModalOpen(true);
            }}
            onShareCalendar={(cal) => setShareTargetCal(cal)}
            mobileOpen={mobileMenuOpen}
            onCloseMobile={() => setMobileMenuOpen(false)}
          />
        )}

        <main className="flex-1 min-w-0 flex flex-col">
          {/* Sub-header compact Toolbar: Active Calendar + View Switcher + Actions */}
          {activeCalendar && (
            <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 space-y-3 no-print">
              {/* Row 1: Calendar title + view mode segmented switcher + share/config/new */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-3 h-3 rounded-sm shrink-0"
                    style={{ backgroundColor: activeCalendar.color }}
                  />
                  <h1 className="text-lg font-semibold text-slate-900 tracking-tight truncate">
                    {activeCalendar.name}
                  </h1>
                  <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                    {activeCalendar.year}
                  </span>
                  {isActiveOwner && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCalendar(activeCalendar);
                        setCalModalOpen(true);
                      }}
                      title="Editar sectores, responsables y tipos de evento"
                      className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
                    >
                      <Settings2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {/* View Switcher positioned directly in top toolbar below header */}
                  <div className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200/80 rounded-lg">
                    {([
                      { id: 'calendar', label: 'Calendario' },
                      { id: 'board', label: 'Tablero' },
                      { id: 'list', label: 'Lista' },
                    ] as const).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setViewMode(tab.id)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          viewMode === tab.id
                            ? 'bg-white text-indigo-700 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {user && (
                    <button
                      type="button"
                      onClick={() => setShareTargetCal(activeCalendar)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      Compartir
                    </button>
                  )}

                  {isEditorOrOwner && (
                    <button
                      type="button"
                      onClick={() => openNewEvent(selectedMonth)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Nuevo evento
                    </button>
                  )}
                </div>
              </div>

              {/* Row 2: Search + Quick Filters + Export */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px] max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar evento, sector o responsable..."
                    className="w-full text-xs pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-indigo-400"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  aria-label="Filtrar por tipo de evento"
                  className="text-xs font-medium bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700"
                >
                  <option value="all">Todos los tipos ({events.length})</option>
                  {eventTypes.map((t) => {
                    const count = events.filter((e) => e.category === t.id).length;
                    return (
                      <option key={t.id} value={t.id}>
                        {t.name} ({count})
                      </option>
                    );
                  })}
                </select>

                <select
                  value={filterSector}
                  onChange={(e) => setFilterSector(e.target.value)}
                  aria-label="Filtrar por sector"
                  className="text-xs font-medium bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700"
                >
                  <option value="all">Todos los sectores</option>
                  {sectorOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                <select
                  value={filterAssignee}
                  onChange={(e) => setFilterAssignee(e.target.value)}
                  aria-label="Filtrar por responsable"
                  className="text-xs font-medium bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700"
                >
                  <option value="all">Todos los responsables</option>
                  {assigneeOptions.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>

                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value as EventStatus | 'all')}
                  aria-label="Filtrar por estado"
                  className="text-xs font-medium bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700"
                >
                  <option value="all">Todos los estados</option>
                  {(Object.keys(STATUS_META) as EventStatus[]).map((key) => (
                    <option key={key} value={key}>
                      {STATUS_META[key].label}
                    </option>
                  ))}
                </select>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50 rounded-lg transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Limpiar
                  </button>
                )}

                <div className="ml-auto flex items-center gap-1.5">
                  {user && (
                    <button
                      type="button"
                      onClick={() => setEmailModalOpen(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50/80 border border-indigo-200/80 hover:bg-indigo-100/80 rounded-lg transition-colors"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      Alertas
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => exportEventsToCsv(filteredEvents, eventTypes, activeCalendar.name)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      exportEventsToPdf(
                        filteredEvents,
                        eventTypes,
                        activeCalendar.name,
                        activeCalendar.year
                      );
                      showToast('PDF descargado.');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    PDF
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Main View Canvas */}
          <div className="flex-1 p-4 sm:p-6 print-container">
            {accessDeniedMsg && (
              <div className="mb-4 p-4 text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl">
                {accessDeniedMsg}
              </div>
            )}

            {activeCalendar && (
              <div className="hidden print:block pb-4 mb-4 border-b border-slate-300">
                <h1 className="text-2xl font-bold">
                  {activeCalendar.name} ({activeCalendar.year})
                </h1>
                <p className="text-xs text-slate-600 mt-1">
                  Calendario Crux · {filteredEvents.length} eventos
                </p>
              </div>
            )}

            {loadingCalendars ? (
              <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
                Cargando tus calendarios...
              </div>
            ) : !activeCalendar ? (
              <div className="max-w-lg mx-auto my-12 bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4">
                <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                  <CalendarPlus className="w-6 h-6" />
                </div>
                <h2 className="text-xl font-semibold text-slate-900">
                  Creá tu primer calendario
                </h2>
                <p className="text-sm text-slate-500 leading-relaxed">
                  Tus calendarios son privados por defecto. Podés personalizar tipos de evento, sectores y responsables, y compartir cada calendario con quien quieras.
                </p>
                {user && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCalendar(null);
                      setCalModalOpen(true);
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Nuevo calendario
                  </button>
                )}
              </div>
            ) : loadingEvents ? (
              <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
                Sincronizando eventos...
              </div>
            ) : viewMode === 'calendar' ? (
              <CalendarView
                events={filteredEvents}
                year={activeCalendar.year}
                eventTypes={eventTypes}
                highSeasonMonths={activeCalendar.highSeasonMonths || []}
                selectedMonth={selectedMonth}
                onChangeMonth={setSelectedMonth}
                onSelectEvent={openEventDetails}
                onCreateOnDate={(dateStr, m) => openNewEvent(m, dateStr)}
                onMoveEventDate={handleMoveEventDate}
                canEditEvent={(ev) => Boolean(user) && isEditorOrOwner && Boolean(ev)}
                canCreate={isEditorOrOwner}
              />
            ) : viewMode === 'board' ? (
              <BoardView
                events={filteredEvents}
                eventTypes={eventTypes}
                highSeasonMonths={activeCalendar.highSeasonMonths || []}
                onSelectEvent={openEventDetails}
                onMoveEventMonth={handleMoveEventMonth}
                onCreateInMonth={(m) => openNewEvent(m)}
                canEditEvent={(ev) => Boolean(user) && isEditorOrOwner && Boolean(ev)}
                canCreate={isEditorOrOwner}
              />
            ) : (
              <ListView
                events={filteredEvents}
                eventTypes={eventTypes}
                highSeasonMonths={activeCalendar.highSeasonMonths || []}
                onSelectEvent={openEventDetails}
                onQuickStatusChange={handleQuickStatusChange}
                canEditEvent={canEditEvent}
              />
            )}
          </div>

          {/* Clean legal footer */}
          <footer className="border-t border-slate-200/80 bg-white/70 px-4 sm:px-6 py-4 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2 no-print">
            <span>© {new Date().getFullYear()} Calendario Crux</span>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setLegalDoc('terms')}
                className="hover:text-indigo-600 transition-colors"
              >
                Términos y condiciones
              </button>
              <button
                type="button"
                onClick={() => setLegalDoc('privacy')}
                className="hover:text-indigo-600 transition-colors"
              >
                Política de privacidad
              </button>
            </div>
          </footer>
        </main>
      </div>

      {/* Event Drawer */}
      {activeCalendar && (
        <EventDrawer
          calendar={activeCalendar}
          event={activeEvent}
          isNew={drawerIsNew}
          isOpen={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          onSave={handleSaveEvent}
          onDuplicate={handleDuplicateEvent}
          onDelete={handleDeleteEvent}
          userRole={userRole}
          isLiveFirestore={true}
          currentUserId={user?.uid || null}
          currentUserName={user?.displayName || user?.email?.split('@')[0] || 'Invitado'}
          currentUserEmail={user?.email || ''}
          canEditFull={isEditorOrOwner}
          canEditContributor={
            Boolean(activeEvent) &&
            userRole === 'contributor' &&
            canEditEvent(activeEvent!)
          }
          canEditSharedReminders={
            Boolean(user && activeEvent) &&
            (isEditorOrOwner ||
              (activeEvent!.createdBy === user!.uid && Boolean(myMember)))
          }
          canComment={canComment}
          canDelete={isEditorOrOwner}
          onToast={showToast}
        />
      )}

      {/* Create / Edit Calendar Modal */}
      <CalendarModal
        isOpen={calModalOpen}
        calendar={editingCalendar}
        onClose={() => setCalModalOpen(false)}
        onSave={handleSaveCalendar}
        onDelete={handleDeleteCalendar}
      />

      {/* Per-Calendar Share Modal */}
      <ShareModal
        isOpen={Boolean(liveShareTarget)}
        calendar={liveShareTarget}
        onClose={() => setShareTargetCal(null)}
        members={members}
        isOwner={
          Boolean(user && liveShareTarget) &&
          (liveShareTarget!.ownerId === user!.uid ||
            liveShareTarget!.ownerEmail.toLowerCase() === (user!.email || '').toLowerCase())
        }
        onInviteMember={handleInviteMember}
        onUpdateMemberRole={handleUpdateMemberRole}
        onRemoveMember={handleRemoveMember}
        onToggleShareLink={handleToggleShareLink}
      />

      <EmailRemindersModal
        isOpen={emailModalOpen}
        calendar={activeCalendar}
        events={events}
        userEmail={user?.email || ''}
        canSendAll={isEditorOrOwner}
        onClose={() => setEmailModalOpen(false)}
        onToast={showToast}
      />

      <LegalModal docType={legalDoc} onClose={() => setLegalDoc(null)} />

      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-xl shadow-lg no-print whitespace-nowrap">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CruxWorkspaceApp />
    </ErrorBoundary>
  );
}
