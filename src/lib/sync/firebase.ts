/**
 * Adaptador Firebase (Authentication e-mail/senha + Cloud Firestore, plano gratuito Spark).
 * Carregado sob demanda (import dinâmico) só quando a sincronização está configurada.
 *
 * Estrutura no Firestore:  users/{uid}/records/{encodeURIComponent(chave)}
 *   { k: chave, d: JSON do valor (ou null), x: excluído?, t: carimbo, dev: aparelho, st: serverTimestamp }
 */
import { initializeApp, getApps, deleteApp, type FirebaseApp } from "firebase/app";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut,
  sendPasswordResetEmail, type Auth, type User,
} from "firebase/auth";
import {
  getFirestore, collection, doc, query, where, orderBy, onSnapshot, writeBatch, serverTimestamp, setDoc,
  getDocFromServer, Timestamp, type Firestore,
} from "firebase/firestore";
import type { Backend, Doc } from "./engine";

export interface FirebaseConfig { apiKey: string; authDomain?: string; projectId: string; appId?: string; storageBucket?: string; messagingSenderId?: string }

const OVERLAP_MS = 120_000; // relê 2 min antes do cursor: relógio do servidor e ordem de chegada não perdem nada

export class FirebaseAdapter {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  constructor(public cfg: FirebaseConfig) {
    const name = "lifeos-sync";
    const existing = getApps().find((a) => a.name === name);
    this.app = existing ?? initializeApp(cfg, name);
    this.auth = getAuth(this.app);
    this.db = getFirestore(this.app);
  }
  onUser(cb: (u: User | null) => void) { return onAuthStateChanged(this.auth, cb); }
  get user() { return this.auth.currentUser; }
  async signIn(email: string, pass: string) { return (await signInWithEmailAndPassword(this.auth, email, pass)).user; }
  async signUp(email: string, pass: string) { return (await createUserWithEmailAndPassword(this.auth, email, pass)).user; }
  signOut() { return signOut(this.auth); }
  resetPassword(email: string) { return sendPasswordResetEmail(this.auth, email); }
  async dispose() { try { await deleteApp(this.app); } catch { /* já removido */ } }

  /** Verifica a configuração SEM precisar de login: o tipo de erro do Firebase diz o que está certo/errado. */
  async checkConfig(): Promise<{ ok: boolean; message: string }> {
    try {
      await signInWithEmailAndPassword(this.auth, "teste-conexao@lifeos.invalid", "x-teste-conexao-x");
      return { ok: true, message: "Conexão com o Firebase OK." };
    } catch (e: any) {
      const c: string = e?.code ?? "";
      if (/invalid-credential|user-not-found|wrong-password|invalid-email|too-many-requests/.test(c)) return { ok: true, message: "Conexão com o Firebase OK (Authentication respondeu)." };
      if (/operation-not-allowed|admin-restricted/.test(c)) return { ok: false, message: "Authentication está desativado: no console do Firebase vá em Authentication › Método de login e ative \"E-mail/senha\"." };
      if (/api-key|invalid-api-key/.test(c)) return { ok: false, message: "Chave de API inválida. Copie de novo o firebaseConfig do console." };
      if (/network/.test(c)) return { ok: false, message: "Sem acesso à internet ou o Firebase está bloqueado nesta rede." };
      return { ok: false, message: `Erro: ${c || e?.message || e}` };
    }
  }
  /** Teste completo (precisa estar logado): grava e lê no servidor. */
  async checkWrite(uid: string): Promise<{ ok: boolean; message: string }> {
    try {
      const ref = doc(this.db, "users", uid, "ping", "p");
      await setDoc(ref, { t: serverTimestamp() });
      await getDocFromServer(ref);
      return { ok: true, message: "Leitura e gravação no Firestore funcionando." };
    } catch (e: any) {
      const c: string = e?.code ?? "";
      if (/permission-denied/.test(c)) return { ok: false, message: "Permissão negada: publique as regras de segurança do Firestore (veja o guia)." };
      if (/not-found|failed-precondition/.test(c)) return { ok: false, message: "Firestore não está criado: no console vá em Firestore Database › Criar banco de dados." };
      return { ok: false, message: `Erro: ${c || e?.message || e}` };
    }
  }

  backend(uid: string): Backend {
    const col = collection(this.db, "users", uid, "records");
    return {
      push: async (docs: Doc[]) => {
        const b = writeBatch(this.db);
        for (const d of docs) b.set(doc(col, encodeURIComponent(d.key)), { k: d.key, d: d.d, x: d.del, t: d.ts, dev: d.dev, st: serverTimestamp() });
        // timeout: sem rede o Firestore deixa a promessa pendente; o motor tenta de novo depois
        await Promise.race([b.commit(), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout de rede")), 20000))]);
      },
      listen: (cursor, onDocs, onError) => {
        const from = Timestamp.fromMillis(Math.max(0, cursor - OVERLAP_MS));
        const q = query(col, where("st", ">", from), orderBy("st"));
        return onSnapshot(
          q,
          (snap) => {
            const out: Doc[] = [];
            let cur = cursor;
            snap.docChanges().forEach((ch) => {
              if (ch.type === "removed") return;
              const data = ch.doc.data({ serverTimestamps: "none" }) as any;
              if (ch.doc.metadata.hasPendingWrites || !data.st) return; // ainda não confirmado pelo servidor
              cur = Math.max(cur, (data.st as Timestamp).toMillis());
              out.push({ key: data.k, d: data.d ?? null, del: !!data.x, ts: data.t, dev: data.dev });
            });
            onDocs(out, cur);
          },
          (e) => onError(e as Error)
        );
      },
    };
  }
}

/** Traduz erros do Firebase Auth para português. */
export function authError(e: any): string {
  const c: string = e?.code ?? "";
  const map: Record<string, string> = {
    "auth/invalid-credential": "E-mail ou senha incorretos.",
    "auth/wrong-password": "E-mail ou senha incorretos.",
    "auth/user-not-found": "Não existe conta com esse e-mail. Use \"Criar conta\".",
    "auth/email-already-in-use": "Esse e-mail já tem conta. Use \"Entrar\".",
    "auth/weak-password": "Senha fraca: use pelo menos 6 caracteres.",
    "auth/invalid-email": "E-mail inválido.",
    "auth/network-request-failed": "Sem conexão com a internet.",
    "auth/too-many-requests": "Muitas tentativas. Aguarde alguns minutos.",
    "auth/operation-not-allowed": "Ative \"E-mail/senha\" em Authentication › Método de login no console do Firebase.",
    "auth/invalid-api-key": "Chave de API inválida.",
    "auth/api-key-not-valid.-please-pass-a-valid-api-key.": "Chave de API inválida.",
  };
  return map[c] ?? `Não foi possível concluir (${c || e?.message || "erro"}).`;
}
