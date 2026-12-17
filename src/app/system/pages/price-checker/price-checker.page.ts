import { DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, ElementRef, HostBinding, HostListener, ViewChild, inject } from '@angular/core';
import type { OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCol,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonNote,
  IonPopover,
  IonProgressBar,
  IonRow,
  IonSpinner,
  IonText,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  alertCircleOutline,
  arrowForwardOutline,
  barcodeOutline,
  cameraOutline,
  checkmarkOutline,
  checkmarkSharp,
  closeCircle,
  closeOutline,
  cubeOutline,
  ellipse,
  eyeOffOutline,
  eyeOutline,
  flame,
  keyOutline,
  lockClosedOutline,
  logOutOutline,
  personOutline,
  pricetagsOutline,
  scanOutline,
  storefrontOutline,
} from 'ionicons/icons';

import { ScannerComponent } from '../../../components/scanner/scanner.component';
import { UiHelperService } from '../../../services/core/ui/ui-helper.service';
import type { IPriceCheckerConfig, IPriceCheckerItem, IPriceCheckerSlide, IShopKey } from '../../model';
import { PriceCheckerService } from '../../services/price-checker.service';
import { SessionService } from '../../services/session.service';

@Component({
  selector: 'app-price-checker',
  templateUrl: './price-checker.page.html',
  styleUrls: ['./price-checker.page.scss'],
  imports: [
    DecimalPipe,
    FormsModule,
    ScannerComponent,
    IonBadge,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonCol,
    IonContent,
    IonHeader,
    IonIcon,
    IonInput,
    IonItem,
    IonLabel,
    IonList,
    IonModal,
    IonNote,
    IonPopover,
    IonProgressBar,
    IonRow,
    IonSpinner,
    IonText,
    IonTitle,
    IonToolbar,
  ],
})
export class PriceCheckerPage implements OnDestroy {
  private readonly priceCheckerSer = inject(PriceCheckerService);
  readonly session = inject(SessionService);
  private readonly ui = inject(UiHelperService);
  private readonly router = inject(Router);
  private readonly changeDetector = inject(ChangeDetectorRef);

  @ViewChild('mainScanner') mainScanner?: ScannerComponent;
  @ViewChild('verifyUserInput') verifyUserInput?: IonInput;
  @ViewChild('inlineBarcodeInput') inlineBarcodeInput?: ElementRef<HTMLInputElement>;
  @ViewChild('promoSlider', { read: ElementRef }) promoSlider?: ElementRef<HTMLElement>;
  @ViewChild('scanCard', { read: ElementRef }) scanCard?: ElementRef<HTMLElement>;

  @HostBinding('style.--slide-offset.px') slideOffset = 0;
  @HostBinding('style.--portrait-result-left.px') portraitResultLeft = 0;
  @HostBinding('style.--portrait-result-width.px') portraitResultWidth = 0;

  @HostBinding('class.kiosk-dark')
  get isDarkTheme(): boolean {
    return this.config.theme === 'dark';
  }

  @HostBinding('class.kiosk-portrait')
  get isPortraitLayout(): boolean {
    return this.selectedDisplayType === 'portrait' && this.activeSlides.length > 0;
  }

  get selectedDisplayType(): 'portrait' | 'landscape' {
    if (this.config.display_mode === 'portrait' || this.config.display_mode === 'landscape') {
      return this.config.display_mode;
    }
    return window.innerWidth < window.innerHeight ? 'portrait' : 'landscape';
  }

  slideImage(slide?: IPriceCheckerSlide): string {
    if (!slide) return '';
    return this.selectedDisplayType === 'portrait'
      ? slide.portrait_image_base64 || slide.image_base64
      : slide.image_base64 || slide.portrait_image_base64 || '';
  }

  @HostListener('window:resize')
  onResize(): void {
    this.changeDetector.markForCheck();
  }

  logoNonce: number = Date.now();
  private _logoRefreshIntervalId: ReturnType<typeof setInterval> | null = null;

  get logoUrl(): string {
    const base = this.isDarkTheme ? 'assets/images/smart_pos_logo_white.svg' : 'assets/images/smart_pos_logo.svg';
    return `${base}?t=${this.logoNonce}`;
  }

  config: IPriceCheckerConfig = {
    slide_duration: 5,
    item_info_duration: 10,
    theme: 'light',
    slides: [],
  };
  activeSlides: IPriceCheckerSlide[] = [];
  currentSlideIndex = 0;
  screenState: 'idle' | 'loading' | 'info' | 'not_found' = 'idle';
  isResultExiting = false;

  currentItem: IPriceCheckerItem | null = null;
  lastScannedBarcode = '';
  countdownRemaining = 10;
  countdownProgress = 100;

  inlineBarcode = '';

  isShopKeyModalOpen = false;
  inputShopKey = '';
  isConnectingShop = false;

  isVerifyModalOpen = false;
  verifySubtitle = '';
  verifyUsername = '';
  verifyPassword = '';
  showVerifyPassword = false;
  verifyError = '';
  isVerifyingUser = false;
  private _pendingVerifyAction: 'exit' | 'shop_key' | null = null;

  private _slideIntervalId: ReturnType<typeof setInterval> | null = null;
  private _countdownIntervalId: ReturnType<typeof setInterval> | null = null;
  private _resultExitTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private _slideReturnAnimation: Animation | null = null;
  private _isViewActive = false;
  private _barcodeBuffer = '';
  private _lastKeyStrokeTimestamp = 0;
  private _lookupSeq = 0;

  constructor() {
    addIcons({
      alertCircleOutline,
      arrowForwardOutline,
      barcodeOutline,
      cameraOutline,
      checkmarkOutline,
      checkmarkSharp,
      closeCircle,
      closeOutline,
      cubeOutline,
      ellipse,
      eyeOffOutline,
      eyeOutline,
      flame,
      keyOutline,
      lockClosedOutline,
      logOutOutline,
      personOutline,
      pricetagsOutline,
      scanOutline,
      storefrontOutline,
    });
  }

  async ionViewWillEnter(): Promise<void> {
    this._isViewActive = true;
    this.enterFullscreen();

    await this.session.ensureLoaded();
    if (!this.session.isConnected) {
      await this.router.navigate(['/login'], { replaceUrl: true });
      return;
    }

    await this.loadConfigAndSlides();
    void this.priceCheckerSer.registerDevice();
    this.startSlideShow();
    this.startLogoRefresh();
    this.focusScanInput(150);
  }

  ionViewDidEnter(): void {
    this.focusScanInput(100);
  }

  focusScanInput(delay = 100): void {
    setTimeout(() => {
      if (this.screenState === 'idle' && !this.isShopKeyModalOpen && !this.isVerifyModalOpen) {
        const inputEl = this.inlineBarcodeInput?.nativeElement;
        if (inputEl) {
          inputEl.focus();
          try {
            const len = inputEl.value?.length || 0;
            inputEl.setSelectionRange?.(len, len);
          } catch {
            return;
          }
        }
      }
    }, delay);
  }

  private enterFullscreen(): void {
    try {
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => void;
      };
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      const fsEl = document.fullscreenElement || doc.webkitFullscreenElement;
      if (!fsEl) {
        if (el.requestFullscreen) {
          el.requestFullscreen().catch(() => undefined);
        } else if (el.webkitRequestFullscreen) {
          el.webkitRequestFullscreen();
        }
      }
    } catch {
      return;
    }
  }

  @HostListener('document:pointerdown', ['$event'])
  onDocumentPointerDown(event?: PointerEvent): void {
    if (this._isViewActive && !this.isShopKeyModalOpen && !this.isVerifyModalOpen && !this.mainScanner?.isOpenModal) {
      this.enterFullscreen();
      const target = event?.target as HTMLElement | null;
      const isInteractive = target?.closest(
        'button, ion-button, input, select, textarea, ion-popover, ion-modal, .kiosk-settings-fab',
      );
      if (!isInteractive && this.screenState === 'idle') {
        this.focusScanInput(50);
      }
    }
  }

  private async loadConfigAndSlides(): Promise<void> {
    this.config = await this.priceCheckerSer.getConfig();
    this.activeSlides = this.config.slides.filter((s) => s.is_active);
    if (!this.activeSlides.length) this.activeSlides = this.priceCheckerSer.getDefaultSlides(this.selectedDisplayType);
    this.currentSlideIndex = 0;
    this.changeDetector.markForCheck();
  }

  private stopAllTimers(): void {
    this.stopSlideShow();
    this.stopCountdown();
    this.stopResultExit();
    this.stopLogoRefresh();
  }

  ionViewWillLeave(): void {
    this._isViewActive = false;
    this.stopAllTimers();
  }

  ngOnDestroy(): void {
    this.stopAllTimers();
  }

  startLogoRefresh(): void {
    this.stopLogoRefresh();
    this.logoNonce = Date.now();
    this._logoRefreshIntervalId = setInterval(() => {
      if (this._isViewActive) {
        this.logoNonce = Date.now();
        this.changeDetector.markForCheck();
      }
    }, 3000);
  }

  stopLogoRefresh(): void {
    if (this._logoRefreshIntervalId) {
      clearInterval(this._logoRefreshIntervalId);
      this._logoRefreshIntervalId = null;
    }
  }

  chooseChangeShopKey(): void {
    setTimeout(() => this.openShopKeyModal(), 150);
  }

  chooseLeavePage(): void {
    setTimeout(() => void this.onBackClick(), 150);
  }

  startSlideShow(): void {
    this.stopSlideShow();
    const duration = Math.max(2, this.config.slide_duration || 5) * 1000;
    this._slideIntervalId = setInterval(() => {
      if (this.screenState === 'idle' && this.activeSlides.length > 1) {
        this.currentSlideIndex = (this.currentSlideIndex + 1) % this.activeSlides.length;
        this.changeDetector.markForCheck();
      }
    }, duration);
  }

  stopSlideShow(): void {
    if (this._slideIntervalId) clearInterval(this._slideIntervalId);
    this._slideIntervalId = null;
  }

  goToSlide(index: number): void {
    this.currentSlideIndex = index;
  }

  @HostListener('window:keydown', ['$event'])
  handleKeyboardEvent(event: KeyboardEvent): void {
    if (this.isShopKeyModalOpen || this.isVerifyModalOpen || this.mainScanner?.isOpenModal) return;
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const now = Date.now();
    if (now - this._lastKeyStrokeTimestamp > 200) this._barcodeBuffer = '';
    this._lastKeyStrokeTimestamp = now;

    if (event.key === 'Enter') {
      const code = this._barcodeBuffer.trim();
      this._barcodeBuffer = '';
      if (code) {
        event.preventDefault();
        void this.processBarcode(code);
      }
    } else if (event.key.length === 1) {
      this._barcodeBuffer += event.key;
    }
  }

  async processBarcode(barcode: string): Promise<void> {
    if (!barcode?.trim()) return;
    if (this.screenState === 'idle') {
      const slideBounds = this.promoSlider?.nativeElement.getBoundingClientRect();
      this.slideOffset = !this.isPortraitLayout && slideBounds ? Math.max(0, slideBounds.top - 40) : 0;
      if (this.isPortraitLayout && this.scanCard) {
        const scanBounds = this.scanCard.nativeElement.getBoundingClientRect();
        const parentEl = this.scanCard.nativeElement.parentElement;
        if (parentEl) {
          const layoutBounds = parentEl.getBoundingClientRect();
          this.portraitResultLeft = scanBounds.left - layoutBounds.left;
          this.portraitResultWidth = scanBounds.width;
        }
      }
    }
    this.inlineBarcodeInput?.nativeElement.blur();
    this.stopResultExit();
    this.stopSlideShow();
    this.stopCountdown();

    const lookupSeq = ++this._lookupSeq;
    this.lastScannedBarcode = barcode.trim();
    this.screenState = 'loading';
    this.changeDetector.markForCheck();

    const item = await this.priceCheckerSer.lookupItem(this.lastScannedBarcode, this.session.selected_branch_id);
    if (lookupSeq !== this._lookupSeq) return;
    if (item) {
      this.currentItem = item;
      this.screenState = 'info';
      this.startCountdown(Math.max(2, this.config.item_info_duration || 10));
    } else {
      this.currentItem = null;
      this.screenState = 'not_found';
      this.startCountdown(6);
    }
    this.changeDetector.markForCheck();
  }

  startCountdown(seconds: number): void {
    this.stopCountdown();
    this.countdownRemaining = seconds;
    this.countdownProgress = 100;
    const totalMs = seconds * 1000;
    let elapsedMs = 0;

    this._countdownIntervalId = setInterval(() => {
      elapsedMs += 100;
      this.countdownRemaining = Math.max(0, Math.ceil((totalMs - elapsedMs) / 1000));
      this.countdownProgress = Math.max(0, ((totalMs - elapsedMs) / totalMs) * 100);
      this.changeDetector.markForCheck();
      if (elapsedMs >= totalMs) this.resetToIdle();
    }, 100);
  }

  stopCountdown(): void {
    if (this._countdownIntervalId) clearInterval(this._countdownIntervalId);
    this._countdownIntervalId = null;
  }

  private stopResultExit(): void {
    if (this._resultExitTimeoutId) clearTimeout(this._resultExitTimeoutId);
    this._resultExitTimeoutId = null;
    this._slideReturnAnimation?.cancel();
    this._slideReturnAnimation = null;
    this.isResultExiting = false;
  }

  resetToIdle(onDone?: () => void): void {
    this.stopCountdown();
    if (this.isResultExiting) return;
    const finish = () => {
      const animateReturn = this.screenState === 'info' || this.screenState === 'not_found';
      const slide = this.promoSlider?.nativeElement;
      const previousBounds = slide?.getBoundingClientRect();
      this._resultExitTimeoutId = null;
      this.isResultExiting = false;
      this.screenState = 'idle';
      this.slideOffset = 0;
      this.currentItem = null;
      if (
        animateReturn &&
        slide &&
        previousBounds &&
        typeof slide.animate === 'function' &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        this.changeDetector.detectChanges();
        const targetBounds = slide.getBoundingClientRect();
        this._slideReturnAnimation = slide.animate(
          [
            {
              transform: `translate(${previousBounds.left - targetBounds.left}px, ${previousBounds.top - targetBounds.top}px)`,
            },
            { transform: 'translate(0, 0)' },
          ],
          { duration: 550, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        );
        this._slideReturnAnimation.onfinish = () => {
          this._slideReturnAnimation = null;
          onDone?.();
        };
      } else {
        onDone?.();
      }
      this.startSlideShow();
      this.focusScanInput();
      this.changeDetector.markForCheck();
    };
    if (
      (this.screenState === 'info' || this.screenState === 'not_found') &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      this.isResultExiting = true;
      this.changeDetector.markForCheck();
      this._resultExitTimeoutId = setTimeout(finish, 350);
    } else {
      finish();
    }
  }

  scanAgain_Click(): void {
    this.resetToIdle(() => this.scanCamera_Click());
  }

  scanCamera_Click(): void {
    if (this.mainScanner) void this.mainScanner.scan_Click();
    else this.focusScanInput(50);
  }

  onCameraScan(scannedCode: string): void {
    if (scannedCode) void this.processBarcode(scannedCode);
  }

  submitInlineBarcode(): void {
    const code = this.inlineBarcode.trim();
    if (!code) {
      this.scanCamera_Click();
      return;
    }
    this.inlineBarcode = '';
    void this.processBarcode(code);
  }

  private openVerifyModal(action: 'exit' | 'shop_key', subtitle: string): void {
    this._pendingVerifyAction = action;
    this.verifySubtitle = subtitle;
    this.verifyUsername = '';
    this.verifyPassword = '';
    this.showVerifyPassword = false;
    this.verifyError = '';
    this.isVerifyingUser = false;
    this.isVerifyModalOpen = true;
    this.changeDetector.markForCheck();
    setTimeout(() => void this.verifyUserInput?.setFocus(), 300);
  }

  closeVerifyModal(): void {
    this.isVerifyModalOpen = false;
    this._pendingVerifyAction = null;
    this.verifyPassword = '';
    this.showVerifyPassword = false;
    this.verifyError = '';
    this.changeDetector.markForCheck();
    this.focusScanInput(200);
  }

  async submitVerify(): Promise<void> {
    if (this.isVerifyingUser) return;

    const u = this.verifyUsername.trim();
    const p = this.verifyPassword || '';
    if (!u || !p) {
      this.verifyError = 'Please enter username and password.';
      return;
    }

    this.verifyError = '';
    this.isVerifyingUser = true;
    this.changeDetector.markForCheck();
    try {
      const ok = await this.priceCheckerSer.verifyUser(u, p);
      if (!ok) {
        this.verifyError = 'Invalid username or password.';
        return;
      }

      const action = this._pendingVerifyAction;
      this.closeVerifyModal();

      if (action === 'exit') {
        await this.exitPriceCheckerMode();
      } else if (action === 'shop_key') {
        setTimeout(() => this.showShopKeyModal(), 150);
      }
    } catch (e: unknown) {
      const err = e as { error?: { message?: string }; message?: string };
      this.verifyError =
        err?.error?.message || err?.message || 'Unable to verify credentials. Please check your connection.';
    } finally {
      this.isVerifyingUser = false;
      this.changeDetector.markForCheck();
    }
  }

  private async exitPriceCheckerMode(): Promise<void> {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen().catch(() => undefined);
      }
    } catch {
      // ignore fullscreen errors
    }
    await this.session.clearActiveShop();
    await this.router.navigate(['/login'], { replaceUrl: true });
  }

  async onBackClick(): Promise<void> {
    if (!this.session.shop_key) {
      await this.exitPriceCheckerMode();
      return;
    }
    this.openVerifyModal('exit', 'Enter user credentials to switch mode.');
  }

  openShopKeyModal(): void {
    if (this.session.shop_key && this.session.branch_key) {
      this.openVerifyModal('shop_key', 'Enter user credentials to change Shop Key.');
      return;
    }
    this.showShopKeyModal();
  }

  private showShopKeyModal(): void {
    this.inputShopKey =
      this.session.shop_key && this.session.branch_key
        ? `${this.session.shop_key}-${this.session.branch_key}`
        : this.session.shop_key || '';
    this.isShopKeyModalOpen = true;
    this.changeDetector.markForCheck();
  }

  closeShopKeyModal(): void {
    this.isShopKeyModalOpen = false;
    this.changeDetector.markForCheck();
    this.focusScanInput(200);
  }

  selectSavedShop(s: IShopKey): void {
    this.inputShopKey = `${s.shop_key}-${s.branch_key || '1'}`;
  }

  isShopSelected(s: IShopKey): boolean {
    const val = this.inputShopKey.trim().toLowerCase();
    return val === `${s.shop_key}-${s.branch_key || '1'}`.toLowerCase();
  }

  async applyNewShopKey(): Promise<void> {
    if (!this.inputShopKey.trim()) return;

    this.isConnectingShop = true;
    this.changeDetector.markForCheck();
    try {
      const ok = await this.priceCheckerSer.connectShopKey(this.inputShopKey);
      if (ok) {
        await this.loadConfigAndSlides();
        this.resetToIdle();
        const label = `${this.session.shop_title || this.session.shop_key} (${this.session.branch_title || this.session.branch_key})`;
        await this.ui.showToast(`Connected to ${label}`, 2500);
        this.closeShopKeyModal();
      } else {
        await this.ui.alert('Error', 'Shop Key not found or invalid branch. Please verify.');
      }
    } catch (e: unknown) {
      await this.ui.alertError(e);
    } finally {
      this.isConnectingShop = false;
      this.changeDetector.markForCheck();
    }
  }
}
