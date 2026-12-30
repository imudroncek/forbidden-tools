import { Component, createRef } from 'preact';
import { blendColor, coverTopStrip, parseComputedColor, RGB, toHex } from '../../common/themeColor';
import { backgroundFallbackColor } from '../../common/backgroundPalette';
import './Background.css';

interface Props { image: string; }
interface State { themeColor: string; }

/** Resolve the status bar color once per selected image, using the standard page tint rather than the animated overlay. */
export class Background extends Component<Props, State> {
    state: State = {themeColor: '#1c6a73'};
    private backgroundRef = createRef<HTMLDivElement>();
    private generation = 0;

    componentDidMount() { this.loadImage(); }

    componentDidUpdate(previous: Props) {
        if (previous.image !== this.props.image) this.loadImage();
    }

    componentWillUnmount() { this.generation++; }

    private loadImage() {
        const element = this.backgroundRef.current;
        if (!element) return;
        const generation = ++this.generation;
        const width = element.clientWidth || window.innerWidth;
        const height = element.clientHeight || window.innerHeight;
        const rootStyle = getComputedStyle(document.documentElement);
        const base = parseComputedColor(rootStyle.backgroundColor);
        const overlay = parseComputedColor(rootStyle.getPropertyValue('--page-overlay-color').trim());
        const baseColor: RGB = base ? [base[0], base[1], base[2]] : [28, 106, 115];
        const palette = backgroundFallbackColor(this.props.image, width / height);
        const url = getComputedStyle(element).backgroundImage.match(/^url\(["']?(.*?)["']?\)$/)?.[1];
        const apply = (color: RGB) => {
            // A slower, previously selected image must never override the current one.
            if (generation !== this.generation) return;
            const themeColor = toHex(overlay ? blendColor(color, overlay) : color);
            const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
            if (meta && meta.content.toLowerCase() !== themeColor) meta.content = themeColor;
            document.documentElement.style.setProperty('--status-bar-color', themeColor);
            this.setState({themeColor});
        };
        if (!url) { apply(baseColor); return; }

        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.onload = () => {
            if (generation !== this.generation) return;
            apply(this.sampleTop(image, width, height) ?? palette ?? baseColor);
        };
        // If the host prevents canvas readback, verify that the displayed artwork
        // loads before using its precomputed palette. Missing artwork uses the base color.
        image.onerror = () => {
            if (generation !== this.generation) return;
            const displayImage = new Image();
            displayImage.onload = () => apply(palette ?? baseColor);
            displayImage.onerror = () => apply(baseColor);
            displayImage.src = url;
        };
        image.src = url;
    }

    private sampleTop(image: HTMLImageElement, width: number, height: number): RGB | undefined {
        if (!width || !height) return undefined;
        try {
            const crop = coverTopStrip(image.naturalWidth, image.naturalHeight, width, height);
            const canvas = document.createElement('canvas');
            canvas.width = 32;
            canvas.height = 4;
            const context = canvas.getContext('2d');
            if (!context) return undefined;
            context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
            const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
            const average: RGB = [0, 0, 0];
            for (let index = 0; index < pixels.length; index += 4) {
                for (let channel = 0; channel < 3; channel++) average[channel] += pixels[index + channel];
            }
            return average.map(value => Math.round(value / (pixels.length / 4))) as RGB;
        } catch { return undefined; }
    }

    render() {
        return <>
            <div class="background-display">
                <div ref={this.backgroundRef} class={`background background-${this.props.image}`} />
            </div>
            <div class="status-bar-gradient" aria-hidden="true"
                style={{backgroundImage: `linear-gradient(to bottom, ${this.state.themeColor}, transparent)`}} />
        </>;
    }
}
