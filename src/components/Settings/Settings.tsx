import { Component } from 'preact';
import { MdImage } from 'react-icons/md';
import { LocationProvider } from 'preact-iso';
import { appPath } from '../../common/appPath';
import { NavigationSettings, NavigationPosition } from '../../common/navigationSettings';
import { NavigatorContext, NavigatorContextType } from '../Navigator/Context/NavigatorContext';
import { NavigatorButton } from '../Navigator/Button/NavigatorButton';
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
        this.context.navigator?.current?.setChildren([<NavigatorButton label="Show background image" onClick={this.open}><MdImage /></NavigatorButton>]);
    }

    componentWillUnmount() {
        this.context.navigator?.current?.removeChildren();
    }

    private open = () => this.props.onOpen();
    render() { return null; }
}

const positions: {value: NavigationPosition; label: string}[] = [
    {value: 'left', label: 'Left'}, {value: 'right', label: 'Right'}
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
                    <div class="settings-positions" role="group" aria-label="Navigation position">
                        {positions.map(({value, label}) => <button key={value} type="button" aria-pressed={navigation.position === value} onClick={() => onChange({position: value})}>{label}</button>)}
                    </div>
                </section>
                <div class="settings-version"><span>Version</span><span>v{__APP_VERSION__}</span></div>
            </main>
        </div>;
    }
}
