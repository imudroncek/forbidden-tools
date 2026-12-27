import { Component } from 'preact';
import { GiQuillInk } from 'react-icons/gi';
import { Popup } from '../Popup/Popup';
import './RuinName.css';

interface Props {
    name: string;
    disabled?: boolean;
    onRename: (name: string) => void | Promise<void>;
}
interface State {
    editing: boolean;
    draft: string;
    busy: boolean;
    error: string;
}

/** Show the ruin's name as content, with editing confined to a modal. */
export class RuinName extends Component<Props, State> {
    state: State = {editing: false, draft: '', busy: false, error: ''};

    private async rename() {
        const name = this.state.draft.trim();
        if (!name || this.state.busy) return;
        this.setState({busy: true, error: ''});
        try {
            await this.props.onRename(name);
            this.setState({editing: false});
        } catch (error) {
            this.setState({error: error instanceof Error ? error.message : 'Could not rename the ruin.'});
        } finally {
            this.setState({busy: false});
        }
    }

    render() {
        return <>
            <div class="ruin-name">
                <h2 title={this.props.name}>{this.props.name}</h2>
                <button class="icon-button" type="button" title="Rename ruin" aria-label="Rename ruin"
                    disabled={this.props.disabled} onClick={() => this.setState({editing: true, draft: this.props.name, error: ''})}><GiQuillInk /></button>
            </div>
            {this.state.editing && <Popup title="Rename ruin" busy={this.state.busy} onClose={() => this.setState({editing: false})}>
                <form onSubmit={event => {event.preventDefault(); void this.rename();}}>
                    <label for="rename-ruin">Ruin name</label>
                    <input id="rename-ruin" value={this.state.draft} maxLength={120} required autoFocus
                        disabled={this.state.busy} onInput={event => this.setState({draft: event.currentTarget.value})} />
                    {this.state.error && <p role="alert">{this.state.error}</p>}
                    <div class="popup-actions"><button type="submit" disabled={this.state.busy || !this.state.draft.trim()}>Rename</button></div>
                </form>
            </Popup>}
        </>;
    }
}
