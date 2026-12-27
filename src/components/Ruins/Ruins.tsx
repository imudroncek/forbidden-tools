import './Ruins.css'
import bundledRuins from '../../../external/ruins.json';

import { MdCastle, MdClear, MdReplay, MdRefresh } from 'react-icons/md'
import { ProgressOverlay } from '../ProgressOverlay/ProgressOverlay';
import { Component, JSX } from 'preact';
import { NavigatorContext } from '../Navigator/Context/NavigatorContext';
import { Navigator } from '../Navigator/Navigator';
import { NavigatorButton, NavigatorButtonSize } from '../Navigator/Button/NavigatorButton';
import { RuinResult, copyResults, takeRuinForEditing } from '../../common/ruinModel';
import { getRuin, newRuin, saveRuin } from '../../common/ruinStorage';
import { createRuinPrompt, copyRuinPrompt } from '../../common/ruinPrompt';

const DICE_TYPE = {
    D66: "D66",
    D6: "D6"
}

const ROLL_TYPE = {
    MAIN: "MAIN",
    SUB: "SUB"
}

type AdditionalRoll = {
    number: number;
    id: number;
}

type RuinsData = { 
    roll: { 
        from: number; 
        to: number; 
    }; 
    info: string | null; 
    additionalRoll: AdditionalRoll | null; 
}

type RuinsSection = { 
    id: number;
    type: string;
    description: string | null; 
    dice: string; 
    data: RuinsData[]
}

interface Props {}

interface State {
    overlay: boolean;
    ruins: RuinsSection[];
    fetching: boolean;
    result: RuinResult[];
    name: string;
    savedId?: string;
    status: string;
    busy: boolean;
    showPrompt: boolean;
}

export class Ruins extends Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = {
            overlay: false,
            ruins: bundledRuins,
            fetching: false,
            result: [], name: "", status: "", busy: false, showPrompt: false
        }
    }

    static contextType = NavigatorContext;
    private mounted = false;

    async componentDidMount(): Promise<void> {
        this.mounted = true;
        const saved = takeRuinForEditing();
        if (saved) {
            this.setState({result: copyResults(saved.results), name: saved.name, savedId: saved.id});
            this.addExtraButtons();
        }
        this.setState({fetching: true});
        try {
            const ruins = await this.fetchRuinsFile(); 
            this.setState({ruins: ruins});
        } catch (error) {
            console.error(error);
            // The bundled copy keeps generation available offline.
        } finally {
            this.setState({fetching: false});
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
        this.setState({result: [], name: "", savedId: undefined, showPrompt: false, status: ""});
        this.removeExtraButtons();
    }

    removeExtraButtons() {
        const smallNavigator: Navigator = this.context.small.current;
        const largeNavigator: Navigator = this.context.large.current;
        smallNavigator?.removeChildren();
        largeNavigator?.removeChildren();
    }

    addExtraButtons() {
        this.removeExtraButtons();
        const smallNavigator: Navigator = this.context.small.current;
        const largeNavigator: Navigator = this.context.large.current;
        smallNavigator?.addChild(<NavigatorButton size={NavigatorButtonSize.SMALL} onClick={() => this.discardRuin()}><MdClear/></NavigatorButton>);
        smallNavigator?.addChild(<NavigatorButton size={NavigatorButtonSize.SMALL} onClick={() => this.reGenerateRuin()}><MdReplay/></NavigatorButton>);
        largeNavigator?.addChild(<NavigatorButton size={NavigatorButtonSize.LARGE} onClick={() => this.reGenerateRuin()}><MdReplay/></NavigatorButton>);
        largeNavigator?.addChild(<NavigatorButton size={NavigatorButtonSize.LARGE} onClick={() => this.discardRuin()}><MdClear/></NavigatorButton>);
    }

    async reGenerateRuin() {
        this.removeExtraButtons();
        await this.generateRuin();
    }

    async generateRuin() {
        this.setState({overlay: true});
        try {
            if (this.state.ruins.length > 0) {
                this.processRuins();
            } else {
                let retries = 10;
                while (retries > 0 && this.state.fetching) {
                    retries--;
                    await this.delay(5000);
                }
                if (this.state.ruins.length > 0) {
                    this.processRuins();
                } else {
                    console.error("Could not fetch ruins file.");
                    this.setState({fetching: false});
                }
            }
        } catch (error) {
            console.error(error);
        } finally {
            await this.delay(5000);
            this.setState({overlay: false});
            if (this.mounted && this.state.result.length > 0) {
                this.addExtraButtons();
            }
        }
    }

    /** Generate a property and its dependent results. Size also creates buildings. */
    private generateProperty(section: RuinsSection): RuinResult[] {
        const result: RuinResult = {kind: "property", sectionId: section.id, title: section.description ?? "", detail: []};
        const roll = this.roll(1, section.dice);
        const data = section.data.find(data => data.roll.from <= roll && data.roll.to >= roll);
        if (!data) return [result];
        if (data.info !== null) result.detail.push(data.info);
        if (!data.additionalRoll) return [result];
        if (section.id === 5) {
            const count = this.getNumberOfBuildings(data.additionalRoll.number);
            return [result, ...Array.from({length: count}, (_, index) => this.generateBuilding(index + 1))];
        }
        this.processSubRoll(result, data.additionalRoll, false);
        return [result];
    }

    processRuins() {
        this.setState({result: this.state.ruins.filter(section => section.type === ROLL_TYPE.MAIN)
            .flatMap(section => this.generateProperty(section)), status: ""});
    }

    private generateBuilding(number: number): RuinResult {
        const result: RuinResult = {kind: "building", sectionId: 6, title: `Building ${number}`, detail: []};
        this.processSubRoll(result, {number: 1, id: 6}, false);
        this.processSubRoll(result, {number: 1, id: 7}, true);
        this.processSubRoll(result, {number: 1, id: 8}, true);
        return result;
    }

    /** Reroll only this card. Changing the size replaces its dependent building list. */
    private reroll(result: RuinResult) {
        const index = this.state.result.indexOf(result);
        if (index < 0) return;
        const results = [...this.state.result];
        if (result.kind === "building") {
            const number = results.slice(0, index + 1).filter(item => item.kind === "building").length;
            results[index] = this.generateBuilding(number);
        } else {
            const section = this.state.ruins.find(item => item.id === result.sectionId);
            if (!section) return;
            if (section.id === 5) {
                const withoutBuildings = results.filter(item => item.kind !== "building");
                const sizeIndex = withoutBuildings.indexOf(result);
                withoutBuildings.splice(sizeIndex, 1, ...this.generateProperty(section));
                this.setState({result: withoutBuildings, status: ""});
                return;
            } else {
                results.splice(index, 1, ...this.generateProperty(section));
            }
        }
        this.setState({result: results, status: ""});
    }

    private async persist(update: boolean) {
        const name = this.state.name.trim();
        if (!name) { this.setState({status: "Enter a name first."}); return; }
        this.setState({busy: true, status: ""});
        try {
            const results = copyResults(this.state.result);
            const existing = update && this.state.savedId ? await getRuin(this.state.savedId) : undefined;
            if (update && !existing) throw new Error("The original ruin was deleted. Save as new instead.");
            const ruin = existing ? {...existing, name, results, updatedAt: Date.now()} : newRuin(name, results);
            await saveRuin(ruin);
            this.setState({savedId: ruin.id, status: "Ruin saved."});
        } catch (error) {
            this.setState({status: error instanceof Error ? error.message : "Could not save the ruin."});
        } finally {
            this.setState({busy: false});
        }
    }

    private async copyPrompt() {
        try {
            await copyRuinPrompt(this.state.result);
            this.setState({status: "Image prompt copied."});
        } catch {
            this.setState({showPrompt: true, status: "Select and copy the prompt below."});
        }
    }

    private getNumberOfBuildings(number: number) {
        return this.roll(number, DICE_TYPE.D6);
    }

    private processSubRoll(result: RuinResult, additionalRoll: AdditionalRoll, addDescriptions: boolean) {
        this.state.ruins.forEach(section => {
            if (section.id === additionalRoll.id) {
                for (let i = 0; i < additionalRoll.number; i++) {
                    const roll = this.roll(1, section.dice);
                    section.data.forEach((data: RuinsData) => {
                        if (data.roll.from <= roll && data.roll.to >= roll) {
                            if (data.info !== null) {
                                addDescriptions ? result.detail.push(`${section.description}: ${data.info}`) : result.detail.push(data.info);
                            }
                            if (data.additionalRoll !== null) {
                                this.processSubRoll(result, data.additionalRoll, addDescriptions);
                            }
                        }
                    });
                }
            }
        });
    }

    async fetchRuinsFile() {
        const url = "https://raw.githubusercontent.com/imudroncek/forbidden-tools/refs/heads/master/external/ruins.json";
        const response = await fetch(url, {signal: AbortSignal.timeout(5000)});
        if (!response.ok) throw new Error("Could not load ruin tables.");
        return await response.json();
    }

    private roll(number: number, dice: string) {
        let count = 0;
        for (let i = 0; i < number; i++) {
            if (dice === DICE_TYPE.D66) {
                count += this.rollD66();
            } else if (dice === DICE_TYPE.D6) {
                count += this.rollD6();
            } else {
                throw(`Unexpected dice type [${dice}].`);
            }
        }
        return count;
    }

    private rollD66() {
        const A = Math.floor(Math.random() * 6) + 1;
        const B = Math.floor(Math.random() * 6) + 1;
        return (A * 10) + B;
    }

    private rollD6() {
        return Math.floor(Math.random() * 6) + 1;
    }

    private getDetail(result: RuinResult) {
        let out = [<h3 class="ruin-result-heading">{result.title}
            <button type="button" class="ruin-reroll" title="Reroll this result" aria-label={`Reroll ${result.title}`}
                disabled={this.state.busy || !this.state.ruins.length} onClick={() => this.reroll(result)}><MdRefresh /></button>
        </h3>];
        result?.detail.forEach(detail => {
            out.push(
                <p>{detail}</p>
            );
        });
        out.push(<div class={"small-spacer"}></div>);
        return out;
    }

    /** Displays results of one kind without changing how they are generated. */
    private getResults(kind: RuinResult["kind"]): JSX.Element[] {
        return this.state.result
            .filter(result => result.kind === kind)
            .map((result, index) => (
                <div class="result" key={index}>
                    {this.getDetail(result)}
                </div>
            ));
    }

    render() {
        return (
            <div class={"ruins background-blur bellefair-regular"}>
                <ProgressOverlay visible={this.state.overlay} />
                <div hidden={this.state.result.length > 0} class={"text"}>
                    <h1><MdCastle/></h1>
                    <button class={"generate-button bellefair-regular"} onClick={() => this.generateRuin()}>Generate Ruin</button>
                    {this.state.status && <p role="status">{this.state.status}</p>}
                </div>
                <div hidden={this.state.result.length === 0 || this.state.overlay} class={"scrollable"}>
                    <div class="large-spacer" />
                    <div class="ruin-actions">
                        <label for="ruin-name">Ruin name</label>
                        <input id="ruin-name" value={this.state.name} maxLength={120} onInput={event => this.setState({name: event.currentTarget.value})} />
                        <div class="ruin-action-buttons">
                            <button disabled={this.state.busy || !this.state.name.trim()} onClick={() => this.persist(false)}>{this.state.savedId ? "Save as new" : "Save ruin"}</button>
                            {this.state.savedId && <button disabled={this.state.busy || !this.state.name.trim()} onClick={() => this.persist(true)}>Update saved ruin</button>}
                            <button onClick={() => this.copyPrompt()}>Copy image prompt</button>
                            <button onClick={() => this.setState({showPrompt: !this.state.showPrompt})}>{this.state.showPrompt ? "Hide prompt" : "View prompt"}</button>
                        </div>
                        {this.state.showPrompt && <textarea readOnly aria-label="Image prompt" value={createRuinPrompt(this.state.result)} rows={5} />}
                        {this.state.status && <p role="status">{this.state.status}</p>}
                    </div>
                    <section class="ruins-pane ruins-properties" aria-label="Ruin properties">
                        <h2 class="ruins-pane-title">Ruin properties</h2>
                        <div class="ruins-pane-cards">
                            {this.getResults("property")}
                        </div>
                    </section>
                    <section class="ruins-pane ruins-buildings" aria-label="Buildings">
                        <h2 class="ruins-pane-title">Buildings</h2>
                        <div class="ruins-pane-cards">
                            {this.getResults("building")}
                        </div>
                    </section>
                    <div class="large-spacer" />
                </div>
            </div>
        );
    }
}
