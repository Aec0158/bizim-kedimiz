using System;
using System.Text.RegularExpressions;

namespace BizimKedimiz.Data
{
    public sealed class HouseSession : IDisposable
    {
        private readonly IHouseDatabase database;
        private readonly IDisposable roomBinding;
        private readonly IDisposable connectedBinding;
        private readonly IDisposable offsetBinding;
        private IDisposable membershipBinding;
        private string candidate;
        private bool disposed;
        private long serverOffset;

        public string UserId { get; }
        public string RoomId { get; private set; }
        public string OwnerUid { get; private set; }
        public string OtherMemberUid => IsOwner ? PartnerUid : OwnerUid;
        public string PartnerUid { get; private set; }
        public bool IsOwner => OwnerUid == UserId;
        public bool IsConnected { get; private set; }
        public long ServerNow => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() + serverOffset;
        public event Action Changed;
        public event Action<string> Failed;

        internal HouseSession(IHouseDatabase database, string userId)
        {
            this.database = database;
            UserId = userId;
            connectedBinding = database.Watch(".info/connected", value =>
            {
                if (disposed) return;
                IsConnected = (bool?)value ?? false;
                Changed?.Invoke();
            }, Fail);
            offsetBinding = database.Watch(".info/serverTimeOffset",
                value => { if (!disposed) serverOffset = (long?)value ?? 0; }, Fail);
            roomBinding = database.Watch("userRooms/" + userId, value => BindRoom((string)value), error =>
            {
                BindRoom(null);
                Fail(error);
            });
        }

        private void BindRoom(string room)
        {
            if (disposed) return;
            if (room != null && !Regex.IsMatch(room, @"\A[A-Z0-9]{6,10}\z"))
                room = null;
            if (candidate == room) return;

            membershipBinding?.Dispose();
            candidate = room;
            SetMembership(null, null, null);
            if (room == null) return;

            membershipBinding = database.Watch($"rooms/{room}/members", value =>
            {
                if (disposed || candidate != room) return;
                var owner = (string)value?["ownerUid"];
                var partner = (string)value?["partnerUid"];
                if (owner == UserId || partner == UserId)
                    SetMembership(room, owner, partner);
                else
                    SetMembership(null, null, null);
            }, error =>
            {
                if (disposed || candidate != room) return;
                SetMembership(null, null, null);
                Fail(error);
            });
        }

        private void SetMembership(string room, string owner, string partner)
        {
            RoomId = room;
            OwnerUid = owner;
            PartnerUid = partner;
            Changed?.Invoke();
        }

        private void Fail(string error)
        {
            if (!disposed) Failed?.Invoke(error);
        }

        public void Dispose()
        {
            if (disposed) return;
            disposed = true;
            membershipBinding?.Dispose();
            roomBinding.Dispose();
            connectedBinding.Dispose();
            offsetBinding.Dispose();
            IsConnected = false;
            SetMembership(null, null, null);
        }
    }
}
