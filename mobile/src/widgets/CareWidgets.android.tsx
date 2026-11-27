import { Box, Button, Column, Image, Row, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, fillMaxWidth, height, padding, size, width } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';
import type { CalendarCard, CardTimeline, CareCard, StreakCard } from './companionCards';

const streakLayout = (props: CardTimeline<StreakCard>) => {
  'widget';
  const now = Date.now();
  const card = props.frames?.find(frame => frame.at <= now)?.data;
  const ink = card?.mood === 'soon' ? '#5D2030' : '#492C25';
  const paper = card?.mood === 'done' ? '#FFD687' : card?.mood === 'soon' ? '#FFB1A2' : '#FCE8D2';
  return <Box modifiers={[fillMaxSize(), background(paper), cornerRadius(22)]}>
    <Button {...({ target: 'streak' } as object)} modifiers={[fillMaxSize()]}>
      <Column horizontalAlignment="center" verticalArrangement="spaceEvenly" modifiers={[fillMaxSize(), padding(5, 5, 5, 5)]}>
        <Text color={ink} maxLines={1} style={{ fontSize: 12, fontWeight: '800' }}>Ortak Seri</Text>
        <Row verticalAlignment="center">
          <Image source={{ uri: card?.art || card?.flame || 'wv2_flame_0' }} contentScale="fit" modifiers={[size(43, 46)]}/>
          <Column horizontalAlignment="center" modifiers={[padding(2, 0, 0, 0)]}>
            <Text color={ink} maxLines={1} style={{ fontSize: (card?.count.length ?? 0) > 3 ? 17 : 26, fontWeight: '800' }}>{card?.count ?? '—'}</Text>
            <Text color={ink} style={{ fontSize: 10, fontWeight: '600' }}>gün</Text>
          </Column>
        </Row>
        <Text color={ink} maxLines={2} style={{ fontSize: 10, fontWeight: '700', textAlign: 'center' }}>{card?.caption ?? 'Oyunu aç, seriyi gör'}</Text>
      </Column>
    </Button>
  </Box>;
};

const careLayout = (props: CardTimeline<CareCard>) => {
  'widget';
  const now = Date.now();
  const card = props.frames?.find(frame => frame.at <= now)?.data;
  const needs = [
    ['Tokluk', 'wv2_ic_hunger', '#FFD893'],
    ['Mutluluk', 'wv2_ic_joy', '#FBB8C9'],
    ['Enerji', 'wv2_ic_sleep', '#C1D6FC'],
  ];
  return <Box modifiers={[fillMaxSize(), background('#23473F'), cornerRadius(22)]}>
    <Button {...({ target: 'care' } as object)} modifiers={[fillMaxSize()]}>
      <Column verticalArrangement="spaceEvenly" modifiers={[fillMaxSize(), padding(12, 6, 12, 6)]}>
        <Row horizontalArrangement="spaceBetween" verticalAlignment="center" modifiers={[fillMaxWidth()]}>
          <Text color="#FFF5E8" style={{ fontSize: 15, fontWeight: '800' }}>Bakım Nabzı</Text>
          <Text color="#C7E3D9" maxLines={1} modifiers={[width(92)]} style={{ fontSize: 11, fontWeight: '700', textAlign: 'end' }}>{card?.name ?? ''}</Text>
        </Row>
        <Row horizontalArrangement="spaceBetween" modifiers={[fillMaxWidth()]}>
          {needs.map(([label, icon, color], i) => (
            <Column key={label} modifiers={[width(65)]}>
              <Row verticalAlignment="center">
                <Image source={{ uri: icon }} contentScale="fit" modifiers={[size(14, 14)]}/>
                <Text color={color} modifiers={[padding(4, 0, 0, 0)]} style={{ fontSize: 15, fontWeight: '800' }}>{card ? `%${card.scores[i]}` : '—'}</Text>
              </Row>
              <Text color="#FFF5E8" style={{ fontSize: 10, fontWeight: '600' }}>{label}</Text>
              <Box contentAlignment="centerStart" modifiers={[width(60), height(4), background('#4C6C63'), cornerRadius(2)]}>
                {card && card.scores[i] > 0 ? <Box modifiers={[width(Math.max(1, Math.round(60 * card.scores[i] / 100))), height(4), background(color), cornerRadius(2)]}/> : null}
              </Box>
            </Column>
          ))}
        </Row>
        <Text color="#D8ECE5" maxLines={1} style={{ fontSize: 10, fontWeight: '600' }}>{card?.caption ?? 'Bakımı görmek için oyunu aç'}</Text>
      </Column>
    </Button>
  </Box>;
};

const calendarLayout = (props: CardTimeline<CalendarCard>) => {
  'widget';
  const now = Date.now();
  const card = props.frames?.find(frame => frame.at <= now)?.data;
  return <Box modifiers={[fillMaxSize(), background('#F9E1DB'), cornerRadius(22)]}>
    <Button {...({ target: 'streak' } as object)} modifiers={[fillMaxSize()]}>
      <Column verticalArrangement="spaceEvenly" modifiers={[fillMaxSize(), padding(10, 6, 10, 6)]}>
        <Row horizontalArrangement="spaceBetween" verticalAlignment="center" modifiers={[fillMaxWidth()]}>
          <Text color="#642C4D" style={{ fontSize: 15, fontWeight: '800' }}>Pati Takvimi</Text>
          {card && <Text color="#783959" style={{ fontSize: 11, fontWeight: '700' }}>{`${card.complete}/7 ortak gün`}</Text>}
        </Row>
        {card && <Row horizontalArrangement="spaceBetween" modifiers={[fillMaxWidth()]}>
          {card.days.map(({ label, count }, i) => (
            <Column key={label} horizontalAlignment="center">
              <Box contentAlignment="center" modifiers={[size(26, 24), background(count === 2 ? '#783959' : count === 1 ? '#EDB8AB' : '#FFF2EE'), cornerRadius(8)]}>
                <Text color={count === 2 ? '#FFFFFF' : '#642C4D'} style={{ fontSize: 12, fontWeight: '800' }}>{count === 2 ? '✓' : count === 1 ? '½' : count === 0 ? '○' : '—'}</Text>
              </Box>
              <Text color="#642C4D" style={{ fontSize: 9, fontWeight: i === 6 ? '800' : '500' }}>{label}</Text>
            </Column>
          ))}
        </Row>}
        <Text color="#642C4D" maxLines={1} style={{ fontSize: 10, fontWeight: '600' }}>{card?.caption ?? 'Takvimi görmek için oyunu aç'}</Text>
      </Column>
    </Button>
  </Box>;
};

export const streakWidget = createWidget<CardTimeline<StreakCard>>('BizimKedimizStreak', streakLayout, {});
export const careWidget = createWidget<CardTimeline<CareCard>>('BizimKedimizCare', careLayout, {});
export const calendarWidget = createWidget<CardTimeline<CalendarCard>>('BizimKedimizCalendar', calendarLayout, {});
