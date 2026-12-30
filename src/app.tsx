import { LocationProvider, ErrorBoundary, Router, Route } from 'preact-iso';
import { Home } from './components/Home/Home'; 
import { SavedRuins } from './components/SavedRuins/SavedRuins';
import { Links } from './components/Links/Links';
import { Settings } from './components/Settings/Settings';
import { NavigationSettings, loadNavigationSettings, saveNavigationSettings } from './common/navigationSettings';
import { Navigator, NavigatorSize } from './components/Navigator/Navigator';
import { Ruins } from './components/Ruins/Ruins';
import { Background } from './components/Background/Background';

import { appPath } from './common/appPath';

import './app.css'
import { NavigatorContext } from './components/Navigator/Context/NavigatorContext';
import { Component, createRef } from 'preact';
import { BackgroundSwitcher } from './components/Background/Switcher/BackgroundSwitcher';
import { DateSpecificObject, getDateSpecificObject } from './common/common';

const smallRef = createRef<Navigator>();
const largeRef = createRef<Navigator>();

interface Props {}

interface State {
	background: DateSpecificObject;
	navigation: NavigationSettings;
}

export class App extends Component<Props, State> {
	constructor(props: Props) {
		super(props);
		this.state = {
			background: getDateSpecificObject(),
			navigation: loadNavigationSettings()
		}
	}

	private updateNavigation = (navigation: NavigationSettings) => {
		saveNavigationSettings(navigation);
		this.setState({navigation});
	};

	render() {
		return (
			<div class={`app portrait-${this.state.navigation.portrait} landscape-${this.state.navigation.landscape}`}>
				<LocationProvider>
					<Navigator size={NavigatorSize.SMALL} position={this.state.navigation.portrait} ref={smallRef} />
					<Navigator size={NavigatorSize.LARGE} position={this.state.navigation.landscape} ref={largeRef} />
					<NavigatorContext.Provider value={{small: smallRef, large: largeRef}}>
						<ErrorBoundary>
						<Router>
							<Route path={appPath()} component={Home} message={this.state.background.message}/>
							<Route path={appPath('ruins')} component={Ruins} />
							<Route path={appPath('saved-ruins')} component={SavedRuins} />
                            <Route path={appPath('under-construction')} component={SavedRuins} />
							<Route path={appPath('links')} component={Links} />
							<Route path={appPath('settings')} component={Settings} navigation={this.state.navigation} onChange={this.updateNavigation} />
							<Route path={appPath('background')} component={BackgroundSwitcher} background={this.state.background} switchBackground={(nextHoliday) => this.setState({background: nextHoliday})} />
						</Router>
						</ErrorBoundary>
					</NavigatorContext.Provider>
				</LocationProvider> 
				<Background image={this.state.background.holiday} />
			</div>
		)
	}
}