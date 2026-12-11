import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { ContactInput, ContactRecord } from '../types/costing';

const CONTACTS_COLLECTION = 'contacts';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function sanitizeContactInput(input: ContactInput) {
  return {
    name: input.name.trim().slice(0, 120),
    company: (input.company || '').trim().slice(0, 120),
    phone: (input.phone || '').trim().slice(0, 40),
    note: (input.note || '').trim().slice(0, 300),
  };
}

export function subscribeContacts(
  uid: string,
  onData: (contacts: ContactRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const q = query(
    collection(db, CONTACTS_COLLECTION),
    where('ownerId', '==', uid),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const records: ContactRecord[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: String(data.ownerId || ''),
          name: String(data.name || ''),
          company: String(data.company || ''),
          phone: String(data.phone || ''),
          note: String(data.note || ''),
        };
      });
      records.sort((a, b) => a.name.localeCompare(b.name, 'th'));
      onData(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, CONTACTS_COLLECTION);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createContactInFirestore(
  uid: string,
  input: ContactInput
): Promise<string> {
  const clean = sanitizeContactInput(input);
  if (!clean.name) {
    throw new Error('กรุณาระบุชื่อผู้ติดต่อ');
  }
  const contactId = `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `${CONTACTS_COLLECTION}/${contactId}`;
  try {
    await setDoc(doc(db, CONTACTS_COLLECTION, contactId), {
      ownerId: uid,
      name: clean.name,
      company: clean.company,
      phone: clean.phone,
      note: clean.note,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return contactId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateContactInFirestore(
  contactId: string,
  input: ContactInput
): Promise<void> {
  const clean = sanitizeContactInput(input);
  if (!clean.name) {
    throw new Error('กรุณาระบุชื่อผู้ติดต่อ');
  }
  const path = `${CONTACTS_COLLECTION}/${contactId}`;
  try {
    await updateDoc(doc(db, CONTACTS_COLLECTION, contactId), {
      name: clean.name,
      company: clean.company,
      phone: clean.phone,
      note: clean.note,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteContactInFirestore(contactId: string): Promise<void> {
  const path = `${CONTACTS_COLLECTION}/${contactId}`;
  try {
    await deleteDoc(doc(db, CONTACTS_COLLECTION, contactId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
