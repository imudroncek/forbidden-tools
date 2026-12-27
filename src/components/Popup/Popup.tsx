import { Component, createRef, ComponentChildren } from 'preact';
import { MdClose } from 'react-icons/md';
import './Popup.css';

interface Props {
    title: string;
    onClose: () => void;
    busy?: boolean;
    children: ComponentChildren;
}

/** Native modal: keeps focus inside, supports Escape, and restores focus on close. */
export class Popup extends Component<Props> {
    private dialog = createRef<HTMLDialogElement>();

    componentDidMount() {
        this.dialog.current?.showModal();
    }

    componentWillUnmount() {
        this.dialog.current?.close();
    }

    render() {
        return <dialog ref={this.dialog} class="app-popup bellefair-regular" aria-label={this.props.title}
            onCancel={event => {
                event.preventDefault();
                if (!this.props.busy) this.props.onClose();
            }}>
            <header>
                <h2>{this.props.title}</h2>
                <button type="button" class="icon-button" aria-label="Close dialog" title="Close dialog"
                    disabled={this.props.busy} onClick={this.props.onClose}><MdClose /></button>
            </header>
            <div class="popup-content">{this.props.children}</div>
        </dialog>;
    }
}
