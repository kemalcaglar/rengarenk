import { Logger } from '@nestjs/common';
import sharp from 'sharp';

/**
 * Katalog fotoğrafında arka planı kaldırma (Karar 34; sahip isteği, 2 Ocak 2027). Ayırıcı aracın maskesini (her piksel
 * için 0–255 örtücülük, fotoğrafla aynı boyda, tek kanal) döner; gösterilen kopya bu maskeyle stüdyo görünümünde
 * üretilir (`foto-isle.ts` `vitrinUret`). Fotoğrafa gitmeden önce plaka kapatılır.
 *
 * `yerel`: BiRefNet lite (ZhengPeng7/BiRefNet, MIT lisansı; ONNX kopyası onnx-community/BiRefNet_lite-ONNX). Sunucunun
 * kendisinde, yalnızca işçide çalışır; fotoğraf dışarı gitmez. Bellek: ayrılmış bellek havuzu kapalıyken tepe ~500 MB
 * (açıkken 7–9 GB'a çıkıyordu), tek iş parçacığıyla fotoğraf başına ~15 sn. Model ilk işte yüklenir, 10 dk boşta
 * kalınca bırakılır; işler sırayla yapılır.
 */

export interface ArkaPlanAyirici {
  readonly ad: 'none' | 'yerel' | 'test';
  /** Aracın maskesi (genişlik × yükseklik bayt); ayırıcı kapalıysa null */
  maske(jpeg: Buffer, width: number, height: number): Promise<Buffer | null>;
}

export const ARKA_PLAN = Symbol('ARKA_PLAN');

export class KapaliArkaPlan implements ArkaPlanAyirici {
  readonly ad = 'none';
  async maske(): Promise<null> {
    return null;
  }
}

/** Modelin giriş boyu ve ImageNet normalleştirmesi (preprocessor_config.json) */
const N = 1024;
const ORT = [0.485, 0.456, 0.406];
const SAPMA = [0.229, 0.224, 0.225];
const BOSTA_BIRAK_MS = 10 * 60_000;

type Oturum = {
  inputNames: readonly string[];
  outputNames: readonly string[];
  run(girdi: Record<string, unknown>): Promise<Record<string, { data: unknown }>>;
  release(): Promise<void>;
};

export class YerelArkaPlan implements ArkaPlanAyirici {
  readonly ad = 'yerel';
  private readonly log = new Logger('ArkaPlan');
  private oturum: Promise<Oturum> | null = null;
  private sira: Promise<unknown> = Promise.resolve();
  private zamanlayici: NodeJS.Timeout | null = null;

  constructor(private readonly modelYolu: string) {}

  private async ac(): Promise<Oturum> {
    // Yalnızca işçide ve ilk işte yüklenir: API süreci kitaplığı hiç açmaz
    const ort = await import('onnxruntime-node');
    const t = Date.now();
    const s = await ort.InferenceSession.create(this.modelYolu, {
      intraOpNumThreads: 1,
      interOpNumThreads: 1,
      graphOptimizationLevel: 'all',
      enableCpuMemArena: false,
      enableMemPattern: false,
    });
    this.log.log(`model yüklendi (${Date.now() - t} ms)`);
    return s as unknown as Oturum;
  }

  private bostaBirak() {
    if (this.zamanlayici) clearTimeout(this.zamanlayici);
    this.zamanlayici = setTimeout(() => {
      const o = this.oturum;
      this.oturum = null;
      void o?.then((s) => s.release()).catch(() => undefined);
    }, BOSTA_BIRAK_MS);
    this.zamanlayici.unref();
  }

  maske(jpeg: Buffer, width: number, height: number): Promise<Buffer> {
    const is = this.sira.then(() => this.calistir(jpeg, width, height));
    this.sira = is.catch(() => undefined);
    return is;
  }

  private async calistir(jpeg: Buffer, width: number, height: number): Promise<Buffer> {
    if (!this.oturum) this.oturum = this.ac();
    let s: Oturum;
    try {
      s = await this.oturum;
    } catch (e) {
      this.oturum = null;
      throw e;
    }
    const ort = await import('onnxruntime-node');
    const { data } = await sharp(jpeg)
      .resize(N, N, { fit: 'fill' })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const t = new Float32Array(3 * N * N);
    for (let i = 0; i < N * N; i++)
      for (let c = 0; c < 3; c++)
        t[c * N * N + i] = ((data[i * 3 + c] ?? 0) / 255 - (ORT[c] ?? 0)) / (SAPMA[c] ?? 1);
    const giris = s.inputNames[0] ?? 'input_image';
    const cikis = s.outputNames[s.outputNames.length - 1] ?? 'output_image';
    const r = await s.run({ [giris]: new ort.Tensor('float32', t, [1, 3, N, N]) });
    const cikti = r[cikis]?.data as Float32Array;
    const m = Buffer.alloc(N * N);
    for (let i = 0; i < N * N; i++) m[i] = Math.round(255 / (1 + Math.exp(-(cikti[i] ?? -20))));
    this.bostaBirak();
    return sharp(m, { raw: { width: N, height: N, channels: 1 } })
      .resize(width, height, { fit: 'fill', kernel: 'lanczos3' })
      .extractChannel(0)
      .raw()
      .toBuffer();
  }
}

/** Ortam ayarından ayırıcı (`ARKA_PLAN_PROVIDER`) */
export function arkaPlanOlustur(env: {
  ARKA_PLAN_PROVIDER: 'none' | 'yerel';
  ARKA_PLAN_MODEL: string;
}): ArkaPlanAyirici {
  return env.ARKA_PLAN_PROVIDER === 'yerel' ? new YerelArkaPlan(env.ARKA_PLAN_MODEL) : new KapaliArkaPlan();
}
