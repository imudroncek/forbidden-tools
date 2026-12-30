import { Component } from 'preact';
import { MdImage } from 'react-icons/md';
import { LocationProvider } from 'preact-iso';
import { appPath } from '../../common/appPath';
import { NavigationSettings, LandscapePosition, PortraitPosition } from '../../common/navigationSettings';
import { NavigatorContext, NavigatorContextType } from '../Navigator/Context/NavigatorContext';
import { NavigatorButton, NavigatorButtonSize } from '../Navigator/Button/NavigatorButton';
import './Settings.css';

interface Props {
    navigation: NavigationSettings;
    onChange: (navigation: NavigationSettings) => void;
}

/** Register the existing background preview only while the Settings page is open. */
class BackgroundAction extends Component<{onOpen: () => void}> {
    static contextType = NavigatorContext;
    declare context: NavigatorContextType;

    componentDidMount() {
        this.context.small?.current?.setChildren([<NavigatorButton size={NavigatorButtonSize.SMALL} label="Show background image" onClick={this.open}><MdImage /></NavigatorButton>]);
        this.context.large?.current?.setChildren([<NavigatorButton size={NavigatorButtonSize.LARGE} label="Show background image" onClick={this.open}><MdImage /></NavigatorButton>]);
    }

    componentWillUnmount() {
        this.context.small?.current?.removeChildren();
        this.context.large?.current?.removeChildren();
    }

    private open = () => this.props.onOpen();
    render() { return null; }
}

const portraitPositions: {value: PortraitPosition; label: string}[] = [
    {value: 'left', label: 'Left'}, {value: 'right', label: 'Right'}
];
const landscapePositions: {value: LandscapePosition; label: string}[] = [
    {value: 'top-left', label: 'Top left'}, {value: 'top-right', label: 'Top right'},
    {value: 'bottom-left', label: 'Bottom left'}, {value: 'bottom-right', label: 'Bottom right'}
];

export class Settings extends Component<Props> {
    static contextType = LocationProvider.ctx;

    render() {
        const {navigation, onChange} = this.props;
        return <div class="settings-page background-blur bellefair-regular">
            <BackgroundAction onOpen={() => this.context.route(appPath('background'))} />
            <main class="settings-content">
                <h2>Settings</h2>
                <section aria-label="Navigation position" class="settings-section">
                    <h3>Navigation position</h3>
                    <div class="settings-position-groups">
                        <div>
                            <div class="settings-label">Portrait</div>
                            <div class="settings-positions" role="group" aria-label="Portrait navigation position">
                                {portraitPositions.map(({value, label}) => <button key={value} type="button" aria-pressed={navigation.portrait === value} onClick={() => onChange({...navigation, portrait: value})}>{label}</button>)}
                            </div>
                        </div>
                        <div>
                            <div class="settings-label">Landscape</div>
                            <div class="settings-positions" role="group" aria-label="Landscape navigation position">
                                {landscapePositions.map(({value, label}) => <button key={value} type="button" aria-pressed={navigation.landscape === value} onClick={() => onChange({...navigation, landscape: value})}>{label}</button>)}
                            </div>
                        </div>
                    </div>
                </section>
                <div class="settings-version"><span>Version</span><span>v{__APP_VERSION__}</span></div>
            </main>
        </div>;
    }
}
