import { Component } from 'preact';
import { MdArrowBack, MdCastle, MdEdit, MdImage } from 'react-icons/md';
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

interface State {
    ruins: SavedRuin[];
    selected?: string;
    name: string;
    loading: boolean;
    busy: boolean;
    status: string;
    showPrompt: boolean;
}

export class SavedRuins extends Component<{}, State> {
    static contextType = NavigatorContext;
    state: State = {ruins: [], name: '', loading: true, busy: false, status: '', showPrompt: false};

    async componentDidMount() {
        await this.refresh();
    }

    componentDidUpdate(_previousProps: Readonly<{}>, previousState: Readonly<State>) {
        if (previousState.selected !== this.state.selected || previousState.busy !== this.state.busy) {
            this.updateContextualActions();
        }
    }

    componentWillUnmount() {
        this.clearContextualActions();
    }

    private clearContextualActions() {
        this.context.small?.current?.removeChildren();
        this.context.large?.current?.removeChildren();
    }

    /** Detail-only navigation belongs in the shared navigator, in both layouts. */
    private updateContextualActions() {
        if (!this.state.selected) {
            this.clearContextualActions();
            return;
        }
        const back = () => this.setState({selected: undefined, status: '', showPrompt: false});
        const edit = () => {
            const ruin = this.state.ruins.find(item => item.id === this.state.selected);
            if (ruin) this.load(ruin);
        };
        const addActions = (navigator: Navigator | undefined, size: NavigatorButtonSize) => {
            navigator?.setChildren([
                <NavigatorButton size={size} label="Back to saved ruins" disabled={this.state.busy} onClick={back}><MdArrowBack /></NavigatorButton>,
                <NavigatorButton size={size} label="Load into generator" disabled={this.state.busy} onClick={edit}><MdEdit /></NavigatorButton>
            ]);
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

    /** Serialize user actions and show a useful success or error message. */
    private async run(action: () => Promise<void>, success: string) {
        this.setState({busy: true, status: ''});
        try {
            await action();
            await this.refresh();
            this.setState({status: success});
        } catch (error) {
            this.setState({status: this.message(error)});
        } finally {
            this.setState({busy: false});
        }
    }

    private select(ruin: SavedRuin) {
        this.setState({selected: ruin.id, name: ruin.name, status: '', showPrompt: false});
    }

    private update(ruin: SavedRuin, changes: Partial<SavedRuin>, status: string) {
        return this.run(() => saveRuin({...ruin, ...changes, updatedAt: Date.now()}), status);
    }

    private load(ruin: SavedRuin) {
        queueRuinForEditing(ruin);
        this.context.large?.current?.navigateTo('ruins');
    }

    private async copy(ruin: SavedRuin) {
        try {
            await copyRuinPrompt(ruin.results);
            this.setState({status: 'Image prompt copied.'});
        } catch {
            this.setState({showPrompt: true, status: 'Select and copy the prompt below.'});
        }
    }

    private renderDetail(ruin: SavedRuin) {
        return <section class="saved-ruin-detail">
            <div class="saved-ruin-illustration"><RuinImage image={ruin.illustration} name={ruin.name} /></div>
            <label class="saved-ruin-upload">
                {ruin.illustration ? 'Replace illustration' : 'Upload illustration'}
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={this.state.busy}
                    onChange={event => {
                        const file = event.currentTarget.files?.[0];
                        event.currentTarget.value = '';
                        if (file) this.run(async () => {
                            await validateImage(file);
                            await saveRuin({...ruin, illustration: file, updatedAt: Date.now()});
                        }, 'Illustration saved.');
                    }} />
            </label>
            {ruin.illustration && <button disabled={this.state.busy} onClick={() => this.update(ruin, {illustration: undefined}, 'Illustration removed.')}>Remove illustration</button>}
            <label for="saved-ruin-name">Ruin name</label>
            <input id="saved-ruin-name" maxLength={120} value={this.state.name} onInput={event => this.setState({name: event.currentTarget.value})} />
            <div class="saved-ruin-buttons">
                <button disabled={this.state.busy || !this.state.name.trim()} onClick={() => this.update(ruin, {name: this.state.name.trim()}, 'Name saved.')}>Rename</button>
                <button onClick={() => this.copy(ruin)}>Copy image prompt</button>
                <button onClick={() => this.setState({showPrompt: !this.state.showPrompt})}>{this.state.showPrompt ? 'Hide prompt' : 'View prompt'}</button>
                <button disabled={this.state.busy} onClick={() => this.run(() => exportRuins([ruin]), 'Backup exported.')}>Export ruin</button>
                <button disabled={this.state.busy} onClick={() => {
                    if (confirm(`Delete "${ruin.name}"? This cannot be undone.`)) {
                        this.run(async () => { await deleteRuin(ruin.id); this.setState({selected: undefined}); }, 'Ruin deleted.');
                    }
                }}>Delete ruin</button>
            </div>
            {this.state.showPrompt && <textarea readOnly aria-label="Image prompt" rows={6} value={createRuinPrompt(ruin.results)} />}
            <div class="saved-ruin-results">
                {ruin.results.map((result, index) => <article key={index}>
                    <h3>{result.title}</h3>
                    {result.detail.map((detail, i) => <p key={i}>{detail}</p>)}
                </article>)}
            </div>
        </section>;
    }

    render() {
        const selected = this.state.ruins.find(ruin => ruin.id === this.state.selected);
        return <div class="saved-ruins background-blur bellefair-regular">
            <main aria-label="Saved ruins">
                {this.state.status && <p role="status" class="saved-ruin-status">{this.state.status}</p>}
                {selected ? this.renderDetail(selected) : <>
                    <div class="saved-ruin-buttons">
                        <label class="saved-ruin-upload">Import backup
                            <input type="file" accept=".json,application/json" disabled={this.state.busy}
                                onChange={event => {
                                    const file = event.currentTarget.files?.[0];
                                    event.currentTarget.value = '';
                                    if (file) this.run(async () => { await importRuins(file); }, 'Ruins imported as new entries.');
                                }} />
                        </label>
                    </div>
                    {this.state.loading ? <p>Loading saved ruins…</p> : this.state.ruins.length === 0 ?
                        <p>No saved ruins yet. Generate and save one to start your collection.</p> :
                        <div class="saved-ruin-list">
                            {this.state.ruins.map(ruin => <button key={ruin.id} class="saved-ruin-card" disabled={this.state.busy} onClick={() => this.select(ruin)}>
                                <div class="saved-ruin-thumbnail">{ruin.illustration ? <RuinImage image={ruin.illustration} name={ruin.name} /> : <MdCastle />}</div>
                                <span><strong>{ruin.name}</strong><small>{ruin.results.find(r => r.sectionId === 2)?.detail[0]} · {ruin.results.filter(r => r.kind === 'building').length} buildings</small></span>
                            </button>)}
                        </div>}
                </>}
            </main>
        </div>;
    }
}
