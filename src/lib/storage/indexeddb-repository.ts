import { generateId } from "@/lib/utils";
import type {
  ActivityLog,
  CreateTemplateInput,
  DashboardStats,
  TemplateRecord,
  TemplateSummary,
  UpdateTemplateInput,
} from "@/types/template";
import type { TemplateRepository } from "./repository";

const DB_NAME = "modifile_storage_v1";
const DB_VERSION = 1;

const STORE_TEMPLATES = "templates";
const STORE_ACTIVITIES = "activities";
const STORE_META = "meta";

const META_KEY_STATS = "stats";

interface MetaStatsRecord {
  key: string;
  totalGeneratedLetters: number;
  seededSample?: boolean;
  seededFlags?: Record<string, boolean>;
}

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof indexedDB !== "undefined";
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isBrowser()) {
      reject(new Error("IndexedDB hanya tersedia di browser."));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_TEMPLATES)) {
        const tplStore = db.createObjectStore(STORE_TEMPLATES, {
          keyPath: "id",
        });
        tplStore.createIndex("createdAt", "createdAt", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_ACTIVITIES)) {
        const actStore = db.createObjectStore(STORE_ACTIVITIES, {
          keyPath: "id",
        });
        actStore.createIndex("timestamp", "timestamp", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: "key" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Gagal membuka IndexedDB."));
  });
}

function promisifyRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Operasi IndexedDB gagal."));
  });
}

function waitTransaction(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error("Transaksi IndexedDB gagal."));
    tx.onabort = () =>
      reject(tx.error ?? new Error("Transaksi IndexedDB dibatalkan."));
  });
}

function normalizeRecord(record: TemplateRecord): TemplateRecord {
  const inferredType =
    record.fileType ??
    (record.originalFileName?.toLowerCase().endsWith(".xlsx")
      ? "xlsx"
      : "docx");
  return {
    ...record,
    fileType: inferredType,
  };
}

function toSummary(record: TemplateRecord): TemplateSummary {
  const normalized = normalizeRecord(record);
  const { fileData: _ignored, ...summary } = normalized;
  void _ignored;
  return summary;
}

export class IndexedDBTemplateRepository implements TemplateRepository {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private getDb(): Promise<IDBDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = openDatabase();
    }
    return this.dbPromise;
  }

  private async getMetaStats(db: IDBDatabase): Promise<MetaStatsRecord> {
    const tx = db.transaction(STORE_META, "readonly");
    const store = tx.objectStore(STORE_META);
    const existing = await promisifyRequest<MetaStatsRecord | undefined>(
      store.get(META_KEY_STATS)
    );
    return (
      existing ?? {
        key: META_KEY_STATS,
        totalGeneratedLetters: 0,
        seededSample: false,
        seededFlags: {},
      }
    );
  }

  async listTemplates(): Promise<TemplateSummary[]> {
    const db = await this.getDb();
    const tx = db.transaction(STORE_TEMPLATES, "readonly");
    const store = tx.objectStore(STORE_TEMPLATES);
    const all = await promisifyRequest<TemplateRecord[]>(store.getAll());
    return all
      .sort((a, b) => {
        if (a.groupId && b.groupId && a.groupId === b.groupId) {
          return (a.groupOrder ?? 99) - (b.groupOrder ?? 99);
        }
        return (
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      })
      .map(toSummary);
  }

  async getTemplateById(id: string): Promise<TemplateRecord | null> {
    const db = await this.getDb();
    const tx = db.transaction(STORE_TEMPLATES, "readonly");
    const store = tx.objectStore(STORE_TEMPLATES);
    const record = await promisifyRequest<TemplateRecord | undefined>(
      store.get(id)
    );
    return record ? normalizeRecord(record) : null;
  }

  async createTemplate(input: CreateTemplateInput): Promise<TemplateRecord> {
    const db = await this.getDb();
    const now = new Date().toISOString();

    const clonedData = input.fileData.slice(0);

    const record: TemplateRecord = {
      id: generateId(),
      name: input.name.trim(),
      originalFileName: input.originalFileName,
      fileType: input.fileType,
      fileSize: input.fileSize,
      fileData: clonedData,
      fields: input.fields,
      paperSize: input.paperSize,
      groupId: input.groupId,
      groupName: input.groupName,
      groupOrder: input.groupOrder,
      defaultKey: input.defaultKey,
      isPlaceholder: input.isPlaceholder ?? false,
      createdAt: now,
      updatedAt: now,
      usageCount: 0,
      isSample: input.isSample ?? false,
    };

    const activity: ActivityLog = {
      id: generateId(),
      type: "upload",
      templateId: record.id,
      templateName: record.name,
      timestamp: now,
      details: input.defaultKey
        ? `Grup ${record.groupName ?? "Default"} · "${record.name}" disiapkan (${record.fields.length} variabel)`
        : `Unggah template "${record.name}" (${record.fields.length} variabel)`,
    };

    const tx = db.transaction([STORE_TEMPLATES, STORE_ACTIVITIES], "readwrite");
    tx.objectStore(STORE_TEMPLATES).put(record);
    tx.objectStore(STORE_ACTIVITIES).put(activity);
    await waitTransaction(tx);

    return record;
  }

  async updateTemplate(
    id: string,
    input: UpdateTemplateInput
  ): Promise<TemplateRecord> {
    const db = await this.getDb();
    const existing = await this.getTemplateById(id);
    if (!existing) {
      throw new Error("Template yang ingin diperbarui tidak ditemukan.");
    }

    const now = new Date().toISOString();
    const hasNewFile = Boolean(input.fileData);

    const updated: TemplateRecord = {
      ...existing,
      name: input.name.trim(),
      updatedAt: now,
      ...(input.groupId !== undefined
        ? { groupId: input.groupId || undefined, groupName: input.groupName || undefined }
        : {}),
      ...(hasNewFile && input.fileData
        ? {
            fileData: input.fileData.slice(0),
            originalFileName:
              input.originalFileName ?? existing.originalFileName,
            fileType: input.fileType ?? existing.fileType,
            fileSize: input.fileSize ?? input.fileData.byteLength,
            fields: input.fields ?? existing.fields,
            paperSize: input.paperSize ?? existing.paperSize,
            isSample: false,
            isPlaceholder: false,
          }
        : {}),
    };

    const activity: ActivityLog = {
      id: generateId(),
      type: "update",
      templateId: updated.id,
      templateName: updated.name,
      timestamp: now,
      details: hasNewFile
        ? `Memperbarui file template "${updated.name}" (${updated.fields.length} variabel)`
        : `Mengubah nama template menjadi "${updated.name}"`,
    };

    const tx = db.transaction([STORE_TEMPLATES, STORE_ACTIVITIES], "readwrite");
    tx.objectStore(STORE_TEMPLATES).put(updated);
    tx.objectStore(STORE_ACTIVITIES).put(activity);
    await waitTransaction(tx);

    return updated;
  }

  async deleteTemplate(id: string): Promise<void> {
    const db = await this.getDb();
    const existing = await this.getTemplateById(id);
    if (!existing) return;

    const now = new Date().toISOString();
    const activity: ActivityLog = {
      id: generateId(),
      type: "delete",
      templateId: id,
      templateName: existing.name,
      timestamp: now,
      details: `Menghapus template "${existing.name}"`,
    };

    const tx = db.transaction([STORE_TEMPLATES, STORE_ACTIVITIES], "readwrite");
    tx.objectStore(STORE_TEMPLATES).delete(id);
    tx.objectStore(STORE_ACTIVITIES).put(activity);
    await waitTransaction(tx);
  }

  async recordTemplateUsage(id: string): Promise<void> {
    const db = await this.getDb();
    const existing = await this.getTemplateById(id);
    if (!existing) return;

    const now = new Date().toISOString();
    const updated: TemplateRecord = {
      ...existing,
      lastUsedAt: now,
      updatedAt: now,
      usageCount: (existing.usageCount ?? 0) + 1,
    };

    const tx = db.transaction(STORE_TEMPLATES, "readwrite");
    tx.objectStore(STORE_TEMPLATES).put(updated);
    await waitTransaction(tx);
  }

  async recordDocumentExport(params: {
    templateId: string;
    templateName: string;
    format: "docx" | "xlsx" | "pdf";
    fileName: string;
  }): Promise<void> {
    const db = await this.getDb();
    const now = new Date().toISOString();
    const meta = await this.getMetaStats(db);
    const existing = await this.getTemplateById(params.templateId);

    const updatedMeta: MetaStatsRecord = {
      ...meta,
      totalGeneratedLetters: (meta.totalGeneratedLetters ?? 0) + 1,
    };

    const activityType =
      params.format === "pdf"
        ? "export_pdf"
        : params.format === "xlsx"
          ? "export_xlsx"
          : "export_docx";

    const activity: ActivityLog = {
      id: generateId(),
      type: activityType,
      templateId: params.templateId,
      templateName: params.templateName,
      timestamp: now,
      details: `Export ${params.format.toUpperCase()} · ${params.templateName}`,
    };

    const tx = db.transaction(
      [STORE_TEMPLATES, STORE_ACTIVITIES, STORE_META],
      "readwrite"
    );

    if (existing) {
      tx.objectStore(STORE_TEMPLATES).put({
        ...existing,
        lastUsedAt: now,
        updatedAt: now,
        usageCount: (existing.usageCount ?? 0) + 1,
      });
    }

    tx.objectStore(STORE_META).put(updatedMeta);
    tx.objectStore(STORE_ACTIVITIES).put(activity);
    await waitTransaction(tx);
  }

  async listActivities(limit = 10): Promise<ActivityLog[]> {
    const db = await this.getDb();
    const tx = db.transaction(STORE_ACTIVITIES, "readonly");
    const all = await promisifyRequest<ActivityLog[]>(
      tx.objectStore(STORE_ACTIVITIES).getAll()
    );
    return all
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      )
      .slice(0, limit);
  }

  async getDashboardStats(): Promise<DashboardStats> {
    const db = await this.getDb();
    const [templates, meta, activities] = await Promise.all([
      this.listTemplates(),
      this.getMetaStats(db),
      this.listActivities(1),
    ]);

    return {
      totalTemplates: templates.length,
      totalGeneratedLetters: meta.totalGeneratedLetters ?? 0,
      lastActivity: activities[0] ?? null,
    };
  }

  async hasSeededFlag(flagName: string): Promise<boolean> {
    const db = await this.getDb();
    const meta = await this.getMetaStats(db);
    return Boolean(meta.seededFlags?.[flagName]);
  }

  async markSeededFlag(flagName: string): Promise<void> {
    const db = await this.getDb();
    const meta = await this.getMetaStats(db);
    const tx = db.transaction(STORE_META, "readwrite");
    tx.objectStore(STORE_META).put({
      ...meta,
      seededFlags: {
        ...(meta.seededFlags ?? {}),
        [flagName]: true,
      },
    });
    await waitTransaction(tx);
  }
}
