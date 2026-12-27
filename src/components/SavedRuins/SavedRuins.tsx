import { Component, createRef } from 'preact';
import { MdArrowBack, MdImage, MdAdd, MdUpload, MdDownload, MdDeleteOutline, MdAddPhotoAlternate } from 'react-icons/md';
import { GiCastleRuins, GiScrollQuill, GiScrollUnfurled } from 'react-icons/gi';
import { Popup } from '../Popup/Popup';
import { RuinName } from '../RuinName/RuinName';
import { NavigatorContext } from '../Navigator/Context/NavigatorContext';
import { Navigator } from '../Navigator/Navigator';
import { NavigatorButton, NavigatorButtonSize } from '../Navigator/Button/NavigatorButton';
import { SavedRuin, queueRuinForEditing } from '../../common/ruinModel';
import { listRuins, saveRuin, deleteRuin, validateImage, exportRuins, importRuins } from '../../common/ruinStorage';
import { createRuinPrompt, copyRuinPrompt } from '../../common/ruinPrompt';
import './SavedRuins.css';

/** Creates an image URL only while its card is mounted. */
class RuinImage extends Component<{image?: Blob; name: string}, {url: string}> {
    state = {url: ''};
    componentDidMount() { this.updateUrl(); }
    componentDidUpdate(previous: Readonly<{image?: Blob; name: string}>) {
        if (previous.image !== this.props.image) this.updateUrl();
    }
    componentWillUnmount() { if (this.state.url) URL.revokeObjectURL(this.state.url); }
    private updateUrl() {
        if (this.state.url) URL.revokeObjectURL(this.state.url);
        this.setState({url: this.props.image ? URL.createObjectURL(this.props.image) : ''});
    }
    render() {
        return this.state.url ? <img src={this.state.url} alt={this.props.name} loading="lazy" /> : <MdImage aria-label="No illustration" />;
    }
}

type PopupType = 'prompt' | 'upload' | 'import' | 'delete';

interface State {
    ruins: SavedRuin[];
    selected?: string;
    loading: boolean;
    busy: boolean;
    status: string;
    popup?: PopupType;
    file?: File;
    popupStatus: string;
}

export class SavedRuins extends Component<{}, State> {
    static contextType = NavigatorContext;
    state: State = {ruins: [], loading: true, busy: false, status: '', popupStatus: ''};
    private page = createRef<HTMLDivElement>();
    private listScroll = 0;

    async componentDidMount() {
        await this.refresh();
    }

    componentDidUpdate(_previousProps: Readonly<{}>, previousState: Readonly<State>) {
        if (previousState.selected !== this.state.selected || previousState.busy !== this.state.busy) {
            this.updateContextualActions();
        }
        if (previousState.selected !== this.state.selected && this.page.current) {
            this.page.current.scrollTop = this.state.selected ? 0 : this.listScroll;
        }
    }

    componentWillUnmount() {
        this.clearContextualActions();
    }

    private clearContextualActions() {
        this.context.small?.current?.removeChildren();
        this.context.large?.current?.removeChildren();
    }

    private get selectedRuin() {
        return this.state.ruins.find(item => item.id === this.state.selected);
    }

    /** Detail commands are registered once per selection or busy-state change. */
    private updateContextualActions() {
        if (!this.state.selected) {
            this.clearContextualActions();
            return;
        }
        const addActions = (navigator: Navigator | undefined, size: NavigatorButtonSize) => {
            const actions = [
                <NavigatorButton size={size} label="Back to saved ruins" disabled={this.state.busy} onClick={() => this.setState({selected: undefined, status: ''})}><MdArrowBack /></NavigatorButton>,
                <NavigatorButton size={size} label="Load into generator" disabled={this.state.busy} onClick={() => {
                    const ruin = this.selectedRuin;
                    if (ruin) this.load(ruin);
                }}><GiScrollQuill /></NavigatorButton>,
                <NavigatorButton size={size} label="View prompt" disabled={this.state.busy} onClick={() => this.openPopup('prompt')}><GiScrollUnfurled /></NavigatorButton>,
                <NavigatorButton size={size} label="Export ruin" disabled={this.state.busy} onClick={() => {
                    const ruin = this.selectedRuin;
                    if (ruin) void this.run(() => exportRuins([ruin]), 'Backup exported.');
                }}><MdDownload /></NavigatorButton>,
                <NavigatorButton size={size} label="Delete ruin" disabled={this.state.busy} onClick={() => this.openPopup('delete')}><MdDeleteOutline /></NavigatorButton>
            ];
            navigator?.setChildren(size === NavigatorButtonSize.SMALL ? [...actions].reverse() : actions);
        };
        addActions(this.context.small?.current, NavigatorButtonSize.SMALL);
        addActions(this.context.large?.current, NavigatorButtonSize.LARGE);
    }

    private async refresh() {
        try {
            this.setState({ruins: await listRuins()});
        } catch (error) {
            this.setState({status: this.message(error)});
        } finally {
            this.setState({loading: false});
        }
    }

    private message(error: unknown): string {
        return error instanceof Error ? error.message : 'The operation failed. Check available browser storage.';
    }

    /** Serialize storage changes and leave a failed popup open for retry. */
    private async run(action: () => Promise<void>, success: string): Promise<boolean> {
        if (this.state.busy) return false;
        this.setState({busy: true, status: '', popupStatus: ''});
        try {
            await action();
            await this.refresh();
            this.setState({status: success, popup: undefined, file: undefined});
            return true;
        } catch (error) {
            const message = this.message(error);
            this.setState(this.state.popup ? {popupStatus: message} : {status: message});
            return false;
        } finally {
            this.setState({busy: false});
        }
    }

    private select(ruin: SavedRuin) {
        this.listScroll = this.page.current?.scrollTop ?? 0;
        this.setState({selected: ruin.id, status: ''});
    }

    private update(ruin: SavedRuin, changes: Partial<SavedRuin>, status: string) {
        return this.run(() => saveRuin({...ruin, ...changes, updatedAt: Date.now()}), status);
    }

    private load(ruin: SavedRuin) {
        queueRuinForEditing(ruin);
        this.context.large?.current?.navigateTo('ruins');
    }

    private openPopup(popup: PopupType) {
        this.setState({popup, file: undefined, popupStatus: '', status: ''});
    }

    private closePopup = () => {
        if (!this.state.busy) this.setState({popup: undefined, file: undefined, popupStatus: ''});
    };

    private async copy(ruin: SavedRuin) {
        try {
            await copyRuinPrompt(ruin.results);
            this.setState({popupStatus: 'Image prompt copied.'});
        } catch {
            this.setState({popupStatus: 'Select and copy the prompt text.'});
        }
    }

    /** File selection and confirmation are separate; cancelling never changes stored data. */
    private renderPopup(ruin?: SavedRuin) {
        const {popup, busy, file, popupStatus} = this.state;
        if (!popup) return null;
        if (popup === 'prompt' && ruin) return <Popup title="Image prompt" onClose={this.closePopup}>
            <textarea readOnly aria-label="Image prompt" rows={8} value={createRuinPrompt(ruin.results)} />
            {popupStatus && <p role="status">{popupStatus}</p>}
            <div class="popup-actions"><button onClick={() => void this.copy(ruin)}>Copy prompt</button></div>
        </Popup>;
        if (popup === 'delete' && ruin) return <Popup title="Delete ruin" busy={busy} onClose={this.closePopup}>
            <p>Delete "{ruin.name}"? This cannot be undone.</p>
            {popupStatus && <p role="alert">{popupStatus}</p>}
            <div class="popup-actions">
                <button disabled={busy} onClick={this.closePopup}>Cancel</button>
                <button disabled={busy} onClick={() => void this.run(async () => {
                    await deleteRuin(ruin.id);
                    this.setState({selected: undefined});
                }, 'Ruin deleted.')}>Delete ruin</button>
            </div>
        </Popup>;
        if (popup !== 'import' && !ruin) return null;
        const importing = popup === 'import';
        const title = importing ? 'Import ruin backup' : ruin?.illustration ? 'Replace illustration' : 'Upload illustration';
        return <Popup title={title} busy={busy} onClose={this.closePopup}>
            <form onSubmit={event => {
                event.preventDefault();
                if (!file) return;
                if (importing) void this.run(async () => { await importRuins(file); }, 'Ruins imported as new entries.');
                else if (ruin) void this.run(async () => {
                    await validateImage(file);
                    await saveRuin({...ruin, illustration: file, updatedAt: Date.now()});
                }, 'Illustration saved.');
            }}>
                <label for="ruin-popup-file">{importing ? 'JSON backup' : 'Image file'}</label>
                <input id="ruin-popup-file" type="file" accept={importing ? '.json,application/json' : 'image/png,image/jpeg,image/webp,image/gif'}
                    disabled={busy} onChange={event => this.setState({file: event.currentTarget.files?.[0], popupStatus: ''})} />
                {popupStatus && <p role="alert">{popupStatus}</p>}
                <div class="popup-actions">
                    <button type="button" disabled={busy} onClick={this.closePopup}>Cancel</button>
                    <button type="submit" disabled={busy || !file}>{importing ? 'Import' : 'Upload'}</button>
                </div>
            </form>
        </Popup>;
    }

    private renderDetail(ruin: SavedRuin) {
        const uploadLabel = ruin.illustration ? 'Replace illustration' : 'Upload illustration';
        return <section class="saved-ruin-detail">
            <RuinName name={ruin.name} disabled={this.state.busy} onRename={async name => {
                if (!await this.update(ruin, {name}, 'Name saved.')) throw new Error('Could not rename the ruin.');
            }} />
            <div class="saved-ruin-illustration">
                <RuinImage image={ruin.illustration} name={ruin.name} />
                <div class="illustration-actions">
                    <button class="icon-button" title={uploadLabel} aria-label={uploadLabel} disabled={this.state.busy}
                        onClick={() => this.openPopup('upload')}><MdAddPhotoAlternate /></button>
                    {ruin.illustration && <button class="icon-button" title="Remove illustration" aria-label="Remove illustration"
                        disabled={this.state.busy} onClick={() => void this.update(ruin, {illustration: undefined}, 'Illustration removed.')}><MdDeleteOutline /></button>}
                </div>
            </div>
            <div class="saved-ruin-results">
                {ruin.results.map((result, index) => <article key={index}>
                    <h3>{result.title}</h3>
                    {result.detail.map((detail, i) => <p key={i}>{detail}</p>)}
                </article>)}
            </div>
        </section>;
    }

    render() {
        const selected = this.selectedRuin;
        return <div ref={this.page} class="saved-ruins background-blur bellefair-regular">
            <main aria-label="Saved ruins">
                {this.state.status && <p role="status" class="saved-ruin-status">{this.state.status}</p>}
                {selected ? this.renderDetail(selected) : <>
                    {this.state.loading ? <p>Loading saved ruins…</p> : this.state.ruins.length === 0 ?
                        <p>No saved ruins yet.</p> :
                        <div class="saved-ruin-list">
                            {this.state.ruins.map(ruin => <button key={ruin.id} class="saved-ruin-card" disabled={this.state.busy} onClick={() => this.select(ruin)}>
                                <div class="saved-ruin-thumbnail">{ruin.illustration ? <RuinImage image={ruin.illustration} name={ruin.name} /> : <GiCastleRuins />}</div>
                                <span><strong>{ruin.name}</strong><small>{ruin.results.find(r => r.sectionId === 2)?.detail[0]} · {ruin.results.filter(r => r.kind === 'building').length} buildings</small></span>
                            </button>)}
                        </div>}
                    <div class="saved-ruin-list-actions">
                        <button class="icon-button" title="Generate new ruin" aria-label="Generate new ruin" disabled={this.state.busy}
                            onClick={() => this.context.large?.current?.navigateTo('ruins')}><MdAdd /></button>
                        <button class="icon-button" title="Import backup" aria-label="Import backup" disabled={this.state.busy}
                            onClick={() => this.openPopup('import')}><MdUpload /></button>
                    </div>
                </>}
                {this.renderPopup(selected)}
            </main>
        </div>;
    }
}
