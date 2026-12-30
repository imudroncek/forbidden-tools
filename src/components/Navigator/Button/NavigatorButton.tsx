import './NavigatorButton.css';
import { Component, createRef, JSX } from 'preact';

interface Props {
    toggle?: boolean;
    expanded?: boolean;
    disabled?: boolean;
    label?: string;
    size: NavigatorButtonSize;
    onClick?: () => void;
    onPointerDown?: JSX.PointerEventHandler<HTMLButtonElement>;
    onPointerUp?: JSX.PointerEventHandler<HTMLButtonElement>;
    onPointerCancel?: JSX.PointerEventHandler<HTMLButtonElement>;
    onLostPointerCapture?: JSX.PointerEventHandler<HTMLButtonElement>;
    children: JSX.Element | string;
}

export enum NavigatorButtonSize {
    SMALL = 'navigator-button-small',
    LARGE = 'navigator-button-large'
}

export class NavigatorButton extends Component<Props> {
    private buttonRef = createRef<HTMLButtonElement>();
    private textRef = createRef<HTMLSpanElement>();
    private labelObserver?: ResizeObserver;

    /** Give the width transition an exact target, including after rotating the
     * device or changing a contextual label. The hidden inner text still has
     * its intrinsic width; only its outer wrapper is clipped. */
    private measureLabel = () => {
        const button = this.buttonRef.current;
        const text = this.textRef.current;
        if (button && text) {
            button.style.setProperty('--navigator-label-width', `${Math.ceil(text.getBoundingClientRect().width)}px`);
        }
    };

    componentDidMount() {
        this.measureLabel();
        if (this.textRef.current) {
            this.labelObserver = new ResizeObserver(this.measureLabel);
            this.labelObserver.observe(this.textRef.current);
        }
    }

    componentDidUpdate(previous: Props) {
        if (previous.label !== this.props.label) this.measureLabel();
    }

    componentWillUnmount() { this.labelObserver?.disconnect(); }

    render() {
        return (
            <button ref={this.buttonRef} title={this.props.label} aria-label={this.props.label} aria-expanded={this.props.expanded} disabled={this.props.disabled} class={`navigator-button ${this.props.size}${this.props.toggle ? " navigator-toggle" : ""}`} type="button" onClick={this.props.onClick}
                onPointerDown={this.props.onPointerDown} onPointerUp={this.props.onPointerUp}
                onPointerCancel={this.props.onPointerCancel} onLostPointerCapture={this.props.onLostPointerCapture}
                onContextMenu={this.props.toggle ? event => event.preventDefault() : undefined}>
                <span class="navigator-icon" aria-hidden="true">{this.props.children}</span>
                {this.props.label && <span class="navigator-label" aria-hidden="true"><span ref={this.textRef} class="navigator-label-text">{this.props.label}</span></span>}
            </button>
        )
    }
}