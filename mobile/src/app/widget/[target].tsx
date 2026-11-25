import {Redirect,useLocalSearchParams} from 'expo-router';
import {isWidgetTarget,openWidgetTarget} from '../../lib/widgetLinks';

// bizimkedimiz://widget/<target> from a home-screen widget tap: remember the screen, show the game.
export default function WidgetLink(){
 const {target}=useLocalSearchParams<{target:string}>();
 if(isWidgetTarget(target))openWidgetTarget(target);
 return <Redirect href="/"/>;
}
