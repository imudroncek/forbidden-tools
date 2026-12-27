import { Component, createRef } from 'preact';
import { MdArrowBack, MdImage, MdEdit, MdDescription, MdCastle, MdAdd, MdUpload, MdDownload, MdDeleteOutline, MdAddPhotoAlternate, MdClose } from 'react-icons/md';
import { Popup } from '../Popup/Popup';
import { RuinName } from '../RuinName/RuinName';
import { RuinLayout, RuinResultCard } from '../RuinLayout/RuinLayout';
import { NavigatorContext } from '../Navigator/Context/NavigatorContext';
import { Navigator } from '../Navigator/Navigator';
import { NavigatorButton, NavigatorButtonSize } from '../Navigator/Button/NavigatorButton';
import { SavedRuin, queueRuinForEditing } from '../../common/ruinModel';
import { listRuins, saveRuin, deleteRuin, validateImage, exportRuins, importRuins } from '../../common/ruinStorage';
import { createRuinPrompt, copyRuinPrompt } from '../../common/ruinPrompt';
import './SavedRuins.css';

/** Creates an image URL only while its card is mounted. */
class RuinImage extends Component<{image?: Blob; name: string; eager?: boolean; onDimensions?: (width: number, height: number) => void}, {url: string}> {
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
        return this.state.url ? <img src={this.state.url} alt={this.props.name} loading={this.props.eager ? "eager" : "lazy"}
            onLoad={event => this.props.onDimensions?.(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight)} /> : <MdImage aria-label="No illustration" />;
    }
}

/** Full-viewport modal. A wide image rotates on portrait screens to use the longer edge. */
class RuinImageViewer extends Component<{image: Blob; name: string; onClose: () => void}, {wide: boolean}> {
    state = {wide: true};
    private dialog = createRef<HTMLDialogElement>();

    componentDidMount() { this.dialog.current?.showModal(); }
    componentWillUnmount() { this.dialog.current?.close(); }

    render() {
        return <dialog ref={this.dialog} class={`ruin-image-viewer${this.state.wide ? ' viewer-image-wide' : ''}`}
            aria-label={`Full-screen illustration of ${this.props.name}`}
            onCancel={event => {event.preventDefault(); this.props.onClose();}}>
            <RuinImage image={this.props.image} name={this.props.name} eager
                onDimensions={(width, height) => this.setState({wide: width >= height})} />
            <button type="button" class="icon-button viewer-close" aria-label="Close illustration" title="Close illustration"
                onClick={this.props.onClose}><MdClose /></button>
        </dialog>;
    }
}

type PopupType = 'prompt' | 'upload' | 'import' | 'delete' | 'image';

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
    private list = createRef<HTMLElement>();
    private listScroll = 0;

    async componentDidMount() {
        await this.refresh();
    }

    componentDidUpdate(_previousProps: Readonly<{}>, previousState: Readonly<State>) {
        if (previousState.selected !== this.state.selected || previousState.busy !== this.state.busy) {
            this.updateContextualActions();
        }
        if (previousState.selected && !this.state.selected && this.list.current) {
            this.list.current.scrollTop = this.listScroll;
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
                }}><MdEdit /></NavigatorButton>,
                <NavigatorButton size={size} label="View prompt" disabled={this.state.busy} onClick={() => this.openPopup('prompt')}><MdDescription /></NavigatorButton>,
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
        this.listScroll = this.list.current?.scrollTop ?? 0;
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
        if (popup === 'image') return ruin?.illustration
            ? <RuinImageViewer image={ruin.illustration} name={ruin.name} onClose={this.closePopup} />
            : null;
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
        return <RuinLayout
            header={<>
                <RuinName name={ruin.name} disabled={this.state.busy} onRename={async name => {
                    if (!await this.update(ruin, {name}, 'Name saved.')) throw new Error('Could not rename the ruin.');
                }} />
                {this.state.status && <p role="status">{this.state.status}</p>}
            </>}
            illustration={<div class="saved-ruin-illustration">
                {ruin.illustration ? <button class="illustration-preview" type="button" title="View full-screen illustration"
                    aria-label="View full-screen illustration" onClick={() => this.openPopup('image')}>
                    <RuinImage image={ruin.illustration} name={ruin.name} />
                </button> : <MdImage aria-label="No illustration" />}
                <div class="illustration-actions">
                    <button class="icon-button" title={uploadLabel} aria-label={uploadLabel} disabled={this.state.busy}
                        onClick={() => this.openPopup('upload')}><MdAddPhotoAlternate /></button>
                    {ruin.illustration && <button class="icon-button" title="Remove illustration" aria-label="Remove illustration"
                        disabled={this.state.busy} onClick={() => void this.update(ruin, {illustration: undefined}, 'Illustration removed.')}><MdDeleteOutline /></button>}
                </div>
            </div>}
            properties={ruin.results.filter(result => result.kind === 'property').map((result, index) =>
                <RuinResultCard key={index} result={result} />)}
            buildings={ruin.results.filter(result => result.kind === 'building').map((result, index) =>
                <RuinResultCard key={index} result={result} />)} />;
    }

    render() {
        const selected = this.selectedRuin;
        return <div class="saved-ruins background-blur bellefair-regular">
            {selected ? this.renderDetail(selected) : <main ref={this.list} class="ruin-page-scroll saved-ruin-list-page" aria-label="Saved ruins">
                {this.state.status && <p role="status" class="saved-ruin-status">{this.state.status}</p>}
                    {this.state.loading ? <p>Loading saved ruins…</p> : this.state.ruins.length === 0 ?
                        <p>No saved ruins yet.</p> :
                        <div class="saved-ruin-list">
                            {this.state.ruins.map(ruin => <button key={ruin.id} class="saved-ruin-card" disabled={this.state.busy} onClick={() => this.select(ruin)}>
                                <div class="saved-ruin-thumbnail">{ruin.illustration ? <RuinImage image={ruin.illustration} name={ruin.name} /> : <MdCastle />}</div>
                                <span><strong>{ruin.name}</strong><small>{ruin.results.find(r => r.sectionId === 2)?.detail[0]} · {ruin.results.filter(r => r.kind === 'building').length} buildings</small></span>
                            </button>)}
                        </div>}
                    <div class="saved-ruin-list-actions">
                        <button class="icon-button" title="Generate new ruin" aria-label="Generate new ruin" disabled={this.state.busy}
                            onClick={() => this.context.large?.current?.navigateTo('ruins')}><MdAdd /></button>
                        <button class="icon-button" title="Import backup" aria-label="Import backup" disabled={this.state.busy}
                            onClick={() => this.openPopup('import')}><MdUpload /></button>
                    </div>
            </main>}
            {this.renderPopup(selected)}
        </div>;
    }
}
