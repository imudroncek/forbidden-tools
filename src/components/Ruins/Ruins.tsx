import './Ruins.css'

import { MdClear, MdReplay, MdSave } from 'react-icons/md'
import { Popup } from '../Popup/Popup';
import { RuinName } from '../RuinName/RuinName';
import { RuinLayout, RuinResultCard } from '../RuinLayout/RuinLayout';
import { ProgressOverlay } from '../ProgressOverlay/ProgressOverlay';
import { Component } from 'preact';
import { NavigatorContext } from '../Navigator/Context/NavigatorContext';
import { Navigator } from '../Navigator/Navigator';
import { NavigatorButton, NavigatorButtonSize } from '../Navigator/Button/NavigatorButton';
import { RuinResult, copyResults, nextRuinName, takeRuinForEditing } from '../../common/ruinModel';
import { getRuin, listRuins, newRuin, saveRuin } from '../../common/ruinStorage';
import { bundledRuinData, generateRuinResults, loadRuinData, rerollRuinResult } from '../../common/ruinGenerator';

interface Props {}

interface State {
    overlay: boolean;
    result: RuinResult[];
    name: string;
    savedId?: string;
    status: string;
    busy: boolean;
    savePopup: boolean;
}

export class Ruins extends Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = {
            overlay: false,
            result: [], name: "", status: "", busy: false, savePopup: false
        }
    }

    static contextType = NavigatorContext;
    private mounted = false;
    private tables = bundledRuinData;

    private tablesReady: Promise<void> = Promise.resolve();

    componentDidMount() {
        this.mounted = true;
        this.tablesReady = this.refreshTables();
        const saved = takeRuinForEditing();
        if (saved) {
            // Editing an existing ruin must never reroll its stored results.
            this.setState({result: copyResults(saved.results), name: saved.name, savedId: saved.id});
        } else {
            // Entering from the collection's plus button starts a new draft immediately.
            void this.generateRuin();
        }
    }

    /** Fetch the current tables, keeping the bundled copy available offline. */
    private async refreshTables() {
        const loaded = await loadRuinData();
        if (this.mounted) {
            this.tables = loaded.data;
            if (loaded.error) console.warn("Using bundled ruin tables.", loaded.error);
        }
    }

    componentDidUpdate(_previousProps: Readonly<Props>, previousState: Readonly<State>) {
        if (previousState.overlay !== this.state.overlay || previousState.busy !== this.state.busy ||
            Boolean(previousState.result.length) !== Boolean(this.state.result.length) ||
            previousState.savedId !== this.state.savedId) {
            if (this.state.result.length && !this.state.overlay) this.addExtraButtons();
            else this.removeExtraButtons();
        }
    }

    componentWillUnmount() {
        this.mounted = false;
        this.removeExtraButtons();
    }

    delay(ms: number) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }

    discardRuin() {
        // The collection is the only landing page for the ruin tool.
        this.context.large?.current?.navigateTo('saved-ruins');
    }

    removeExtraButtons() {
        const smallNavigator: Navigator = this.context.small.current;
        const largeNavigator: Navigator = this.context.large.current;
        smallNavigator?.removeChildren();
        largeNavigator?.removeChildren();
    }

    addExtraButtons() {
        const smallNavigator: Navigator = this.context.small.current;
        const largeNavigator: Navigator = this.context.large.current;
        const actions = (size: NavigatorButtonSize) => [
            <NavigatorButton size={size} label="Regenerate ruin" disabled={this.state.busy} onClick={() => this.reGenerateRuin()}><MdReplay /></NavigatorButton>,
            <NavigatorButton size={size} label="Discard ruin" disabled={this.state.busy} onClick={() => this.discardRuin()}><MdClear /></NavigatorButton>,
            <NavigatorButton size={size} label="Save ruin" disabled={this.state.busy} onClick={() => {
                if (this.state.savedId) this.setState({savePopup: true, status: ""});
                else void this.persist(false);
            }}><MdSave /></NavigatorButton>
        ];
        smallNavigator?.setChildren(actions(NavigatorButtonSize.SMALL).reverse());
        largeNavigator?.setChildren(actions(NavigatorButtonSize.LARGE));
    }

    async reGenerateRuin() {
        this.removeExtraButtons();
        await this.generateRuin();
    }

    async generateRuin() {
        if (this.state.busy || this.state.overlay) return;
        const startedAt = Date.now();
        this.setState({overlay: true, status: ""});
        try {
            if (!this.state.name) {
                let name = "Ruin #1";
                try { name = nextRuinName(await listRuins()); }
                catch { /* The draft remains usable if local storage is unavailable. */ }
                if (!this.mounted) return;
                this.setState({name});
            }
            // Let the existing five-second animation cover the initial table fetch.
            // If the request fails, refreshTables retains the bundled data.
            await this.tablesReady;
            if (!this.mounted) return;
            this.setState({result: generateRuinResults(this.tables), status: ""});
        } catch (error) {
            console.error(error);
            if (this.mounted) this.setState({status: "Could not generate the ruin."});
        } finally {
            await this.delay(Math.max(0, 5000 - (Date.now() - startedAt)));
            if (this.mounted) this.setState({overlay: false});
        }
    }

    /** Reroll only this card. Changing the size replaces its dependent building list. */
    private reroll(result: RuinResult) {
        if (this.state.busy || this.state.overlay) return;
        const index = this.state.result.indexOf(result);
        if (index < 0) return;
        try {
            this.setState({result: rerollRuinResult(this.tables, this.state.result, index), status: ""});
        } catch (error) {
            console.error(error);
            this.setState({status: "Could not reroll this card. Its original result was kept."});
        }
    }

    private async persist(update: boolean) {
        if (this.state.busy) return;
        const name = this.state.name.trim();
        if (!name) { this.setState({status: "Enter a name first."}); return; }
        this.setState({busy: true, status: ""});
        try {
            const results = copyResults(this.state.result);
            const existing = update && this.state.savedId ? await getRuin(this.state.savedId) : undefined;
            if (update && !existing) throw new Error("The original ruin was deleted. Save as new instead.");
            const ruin = existing ? {...existing, name, results, updatedAt: Date.now()} : newRuin(name, results);
            await saveRuin(ruin);
            this.setState({savedId: ruin.id, status: "Ruin saved.", savePopup: false});
        } catch (error) {
            this.setState({status: error instanceof Error ? error.message : "Could not save the ruin."});
        } finally {
            this.setState({busy: false});
        }
    }

    /** Displays results of one kind without changing how they are generated. */
    private getResults(kind: RuinResult["kind"]) {
        return this.state.result
            .filter(result => result.kind === kind)
            .map((result, index) => <RuinResultCard key={index} result={result}
                disabled={this.state.busy || this.state.overlay} onReroll={() => this.reroll(result)} />);
    }

    render() {
        return (
            <div class={"ruins background-blur bellefair-regular"}>
                <ProgressOverlay visible={this.state.overlay} />
                {!this.state.result.length && !this.state.overlay && this.state.status && <div class="ruin-generation-error">
                    <p role="status">{this.state.status}</p>
                    <button onClick={() => this.discardRuin()}>Back to saved ruins</button>
                </div>}
                <RuinLayout hidden={this.state.result.length === 0 || this.state.overlay}
                    header={<>
                        <RuinName name={this.state.name} disabled={this.state.busy} onRename={name => this.setState({name, status: ""})} />
                        {this.state.status && !this.state.savePopup && <p role="status">{this.state.status}</p>}
                    </>}
                    properties={this.getResults("property")}
                    buildings={this.getResults("building")} />
                {this.state.savePopup && <Popup title="Save ruin" busy={this.state.busy} onClose={() => this.setState({savePopup: false})}>
                    <p>Update the saved ruin or create a separate copy?</p>
                    {this.state.status && <p role="status">{this.state.status}</p>}
                    <div class="popup-actions">
                        <button disabled={this.state.busy} onClick={() => void this.persist(false)}>Save as new</button>
                        <button disabled={this.state.busy} onClick={() => void this.persist(true)}>Update saved ruin</button>
                    </div>
                </Popup>}
            </div>
        );
    }
}
