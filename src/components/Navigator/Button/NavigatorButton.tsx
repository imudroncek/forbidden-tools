import './NavigatorButton.css';
import { Component, JSX } from 'preact';

interface Props {
    hidden?: boolean;
    toggle?: boolean;
    disabled?: boolean;
    label?: string;
    size: NavigatorButtonSize;
    onClick?: () => void;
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
            <button title={this.props.label} aria-label={this.props.label} hidden={this.state.hidden} disabled={this.props.disabled} class={`navigator-button ${this.props.size}${this.props.toggle ? " navigator-toggle" : ""}`} onClick={this.props.onClick}>{this.props.children}</button>
        )
    }
}