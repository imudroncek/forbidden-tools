import './NavigatorButton.css';
import { Component, JSX } from 'preact';

interface Props {
    hidden?: boolean;
    toggle?: boolean;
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

interface State {
    hidden: boolean;
}

export enum NavigatorButtonSize {
    SMALL = 'navigator-button-small',
    LARGE = 'navigator-button-large'
}

export class NavigatorButton extends Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = {
            hidden: !!props.hidden
        }
    }

    switch() {
        const hidden = this.state.hidden;
        this.setState({
            hidden: !hidden
        });
    }

    render() {
        return (
            <button title={this.props.label} aria-label={this.props.label} hidden={this.state.hidden} disabled={this.props.disabled} class={`navigator-button ${this.props.size}${this.props.toggle ? " navigator-toggle" : ""}`} type="button" onClick={this.props.onClick}
                onPointerDown={this.props.onPointerDown} onPointerUp={this.props.onPointerUp}
                onPointerCancel={this.props.onPointerCancel} onLostPointerCapture={this.props.onLostPointerCapture}
                onContextMenu={this.props.toggle ? event => event.preventDefault() : undefined}>
                <span class="navigator-icon" aria-hidden="true">{this.props.children}</span>
                {this.props.label && <span class="navigator-label" aria-hidden="true">{this.props.label}</span>}
            </button>
        )
    }
}