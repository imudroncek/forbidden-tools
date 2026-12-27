import { LocationProvider, ErrorBoundary, Router, Route } from 'preact-iso';
import { Home } from './components/Home/Home'; 
import { SavedRuins } from './components/SavedRuins/SavedRuins';
import { Links } from './components/Links/Links';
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
}

export class App extends Component<Props, State> {
	constructor(props: Props) {
		super(props);
		this.state = {
			background: getDateSpecificObject()
		}
	}

	render() {
		return (
			<div class={"app"}>
				<LocationProvider>
					<Navigator size={NavigatorSize.SMALL} ref={smallRef} />
					<Navigator size={NavigatorSize.LARGE} ref={largeRef} />
					<NavigatorContext.Provider value={{small: smallRef, large: largeRef}}>
						<ErrorBoundary>
						<Router>
							<Route path={appPath()} component={Home} message={this.state.background.message}/>
							<Route path={appPath('ruins')} component={Ruins} />
							<Route path={appPath('saved-ruins')} component={SavedRuins} />
                            <Route path={appPath('under-construction')} component={SavedRuins} />
							<Route path={appPath('links')} component={Links} />
							<Route path={appPath('background')} component={BackgroundSwitcher} switchBackground={(nextHoliday) => this.setState({background: nextHoliday})} />
						</Router>
						</ErrorBoundary>
					</NavigatorContext.Provider>
				</LocationProvider> 
				<Background image={this.state.background.holiday} />
			</div>
		)
	}
}