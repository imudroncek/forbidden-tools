import { Component, createRef } from 'preact';
import { blendColor, coverTopStrip, parseComputedColor, RGB, toHex } from '../../common/themeColor';
import { backgroundFallbackColor } from '../../common/backgroundPalette';
import './Background.css';

interface Props { image: string; }

/** The main background also supplies the Android PWA theme color. */
export class Background extends Component<Props> {
    private backgroundRef = createRef<HTMLDivElement>();
    private loadedImage?: HTMLImageElement;
    private sample?: RGB;
    private paletteAvailable = false;
    private generation = 0;
    private observer?: MutationObserver;
    private frame = 0;
    private overlayTimer?: ReturnType<typeof setInterval>;

    componentDidMount() {
        this.loadImage();
        window.addEventListener('resize', this.resize);
        const app = this.backgroundRef.current?.closest('.app');
        if (app) {
            this.observer = new MutationObserver(this.scheduleThemeUpdate);
            this.observer.observe(app, {childList: true, subtree: true});
        }
        // The home screen animates its overlay. Read its current tint while active.
        this.overlayTimer = setInterval(() => {
            if (app?.querySelector('.home')) this.scheduleThemeUpdate();
        }, 750);
    }

    componentDidUpdate(previous: Props) {
        if (previous.image !== this.props.image) this.loadImage();
    }

    componentWillUnmount() {
        this.generation++;
        window.removeEventListener('resize', this.resize);
        this.observer?.disconnect();
        clearInterval(this.overlayTimer);
        cancelAnimationFrame(this.frame);
    }

    private loadImage() {
        const element = this.backgroundRef.current;
        if (!element) return;
        const generation = ++this.generation;
        this.loadedImage = undefined;
        this.sample = undefined;
        this.paletteAvailable = false;
        this.scheduleThemeUpdate();
        const url = getComputedStyle(element).backgroundImage.match(/^url\(["']?(.*?)["']?\)$/)?.[1];
        if (!url) return;
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.onload = () => {
            if (generation !== this.generation) return;
            this.loadedImage = image;
            this.paletteAvailable = true;
            this.resize();
        };
        // Confirm the CSS artwork can load without CORS before using its
        // precomputed color palette. A genuinely missing image uses the base color.
        image.onerror = () => {
            if (generation !== this.generation) return;
            const displayImage = new Image();
            displayImage.onload = () => {
                if (generation !== this.generation) return;
                this.paletteAvailable = true;
                this.scheduleThemeUpdate();
            };
            displayImage.src = url;
        };
        image.src = url;
    }

    private resize = () => {
        const image = this.loadedImage;
        const element = this.backgroundRef.current;
        if (image && element && element.clientWidth && element.clientHeight) {
            try {
                const crop = coverTopStrip(image.naturalWidth, image.naturalHeight, element.clientWidth, element.clientHeight);
                const canvas = document.createElement('canvas');
                canvas.width = 32;
                canvas.height = 4;
                const context = canvas.getContext('2d');
                if (context) {
                    context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
                    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
                    const average: RGB = [0, 0, 0];
                    for (let index = 0; index < pixels.length; index += 4) {
                        for (let channel = 0; channel < 3; channel++) average[channel] += pixels[index + channel];
                    }
                    this.sample = average.map(value => Math.round(value / (pixels.length / 4))) as RGB;
                }
            } catch { this.sample = undefined; }
        }
        this.scheduleThemeUpdate();
    };

    private scheduleThemeUpdate = () => {
        if (this.frame) return;
        this.frame = requestAnimationFrame(() => {
            this.frame = 0;
            const app = this.backgroundRef.current?.closest('.app');
            // Every full-page overlay uses the same CSS color, except the animated
            // home page and the unfiltered background preview.
            const overlay = app?.querySelector('.home, .links, .ruins, .saved-ruins, .settings-page');
            const color = overlay ? parseComputedColor(getComputedStyle(overlay).backgroundColor) : undefined;
            const base = parseComputedColor(getComputedStyle(document.documentElement).backgroundColor);
            const element = this.backgroundRef.current;
            const paletteColor = this.paletteAvailable && element?.clientHeight
                ? backgroundFallbackColor(this.props.image, element.clientWidth / element.clientHeight) : undefined;
            const imageColor: RGB = this.sample ?? paletteColor ?? (base ? [base[0], base[1], base[2]] : [28, 106, 115]);
            const theme = toHex(color ? blendColor(imageColor, color) : imageColor);
            const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
            if (meta && meta.content !== theme) meta.content = theme;
        });
    };

    render() {
        return <div class="background-display">
            <div ref={this.backgroundRef} class={`background background-${this.props.image}`} />
        </div>;
    }
}
